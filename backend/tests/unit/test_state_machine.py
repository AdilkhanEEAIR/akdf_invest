from uuid import uuid4

import pytest
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.applications.models import Application, ApplicationStatus
from app.modules.applications.repository import ApplicationRepository
from app.modules.applications.state_machine import (
    SYSTEM,
    TRANSITIONS,
    Actor,
    TransitionContext,
    apply_transition,
)
from app.modules.users.models import UserRole
from tests.factories import Draft, make_draft, make_staff

READY = TransitionContext(
    consent_accepted=True,
    has_rule_evaluation=True,
    has_conclusion=True,
    review_stages_passed=True,
    return_reason="Кворум недостижим: много самоотводов",
    message="Уточните сумму собственного вклада",
    rationale="Проект соответствует условиям фонда и стратегии",
    approved_terms_valid=True,
    comment="комментарий",
)


@pytest.fixture
def draft(db_session: Session) -> Draft:
    return make_draft(db_session)


@pytest.fixture
def staff(db_session: Session) -> dict[str, Actor]:
    return {
        role.value: Actor(role=role.value, user_id=make_staff(db_session, role).id)
        for role in (UserRole.ANALYST, UserRole.BOARD, UserRole.ADMIN)
    }


def owner_of(draft: Draft) -> Actor:
    return Actor(role="applicant", user_id=draft.owner.id, organization_id=draft.organization.id)


def allowed_actor(code: str, draft: Draft, staff: dict[str, Actor]) -> Actor:
    roles = TRANSITIONS[code].actor_roles
    if "applicant" in roles:
        return owner_of(draft)
    if "system" in roles:
        return SYSTEM
    return staff["analyst"] if "analyst" in roles else staff["board"]


def place(application: Application, status: ApplicationStatus) -> None:
    application.status = status


@pytest.mark.parametrize("code", sorted(TRANSITIONS))
@pytest.mark.parametrize("status", list(ApplicationStatus))
def test_transition_runs_only_from_its_source_statuses(
    db_session: Session,
    draft: Draft,
    staff: dict[str, Actor],
    code: str,
    status: ApplicationStatus,
) -> None:
    transition = TRANSITIONS[code]
    actor = allowed_actor(code, draft, staff)
    place(draft.application, status)

    if status in transition.from_statuses:
        entry = apply_transition(db_session, draft.application, code, actor, READY)
        assert draft.application.status == transition.to_status
        assert (entry.from_status, entry.to_status) == (status, transition.to_status)
    else:
        with pytest.raises(AppError) as error:
            apply_transition(db_session, draft.application, code, actor, READY)
        assert error.value.code == "application.invalid_transition"
        assert draft.application.status == status


def test_final_statuses_have_no_way_out() -> None:
    final = {ApplicationStatus.APPROVED, ApplicationStatus.REJECTED, ApplicationStatus.WITHDRAWN}

    for transition in TRANSITIONS.values():
        assert not final & transition.from_statuses


@pytest.mark.parametrize("code", sorted(TRANSITIONS))
@pytest.mark.parametrize("role", ["applicant", "analyst", "board", "admin", "system"])
def test_only_listed_roles_can_run_a_transition(
    db_session: Session, draft: Draft, code: str, role: str
) -> None:
    transition = TRANSITIONS[code]
    place(draft.application, next(iter(transition.from_statuses)))
    actor = Actor(role=role, organization_id=draft.organization.id)

    if role in transition.actor_roles:
        apply_transition(db_session, draft.application, code, actor, READY)
    else:
        with pytest.raises(AppError) as error:
            apply_transition(db_session, draft.application, code, actor, READY)
        assert error.value.code == "auth.forbidden"


@pytest.mark.parametrize(
    ("code", "status"),
    [
        ("T01", ApplicationStatus.DRAFT),
        ("T05", ApplicationStatus.INFO_REQUESTED),
        ("T09", ApplicationStatus.IN_REVIEW),
    ],
)
def test_applicant_acts_only_on_own_organization(
    db_session: Session, draft: Draft, code: str, status: ApplicationStatus
) -> None:
    place(draft.application, status)
    stranger = Actor(role="applicant", user_id=uuid4(), organization_id=uuid4())

    with pytest.raises(AppError) as error:
        apply_transition(db_session, draft.application, code, stranger, READY)

    assert error.value.code == "auth.forbidden"


def test_analyst_can_cancel_a_request_without_a_message(
    db_session: Session, draft: Draft, staff: dict[str, Actor]
) -> None:
    place(draft.application, ApplicationStatus.INFO_REQUESTED)

    apply_transition(
        db_session, draft.application, "T05", staff["analyst"], TransitionContext(cancelling=True)
    )

    assert draft.application.status == ApplicationStatus.IN_REVIEW


@pytest.mark.parametrize(
    ("start", "context", "fields"),
    [
        (
            ("T01", ApplicationStatus.DRAFT),
            TransitionContext(
                missing_fields=("title", "requested_amount"),
                missing_documents=("business_plan",),
            ),
            ["title", "requested_amount", "documents.business_plan", "consent_accepted"],
        ),
        (("T03", ApplicationStatus.PRESCREENING), TransitionContext(), ["rule_evaluation"]),
        (
            ("T04", ApplicationStatus.IN_REVIEW),
            TransitionContext(has_open_info_request=True, message="   "),
            ["open_info_request", "message"],
        ),
        (("T05", ApplicationStatus.INFO_REQUESTED), TransitionContext(), ["message"]),
        (
            ("T06", ApplicationStatus.IN_REVIEW),
            TransitionContext(has_open_info_request=True, pending_documents=("charter",)),
            [
                "conclusion",
                "rule_evaluation",
                "open_info_request",
                "review_stages",
                "documents.charter",
            ],
        ),
        (
            ("T07", ApplicationStatus.COMMITTEE),
            TransitionContext(rationale="Коротко"),
            ["rationale", "approved_terms"],
        ),
        (("T08", ApplicationStatus.COMMITTEE), TransitionContext(), ["rationale"]),
        (("T10", ApplicationStatus.COMMITTEE), TransitionContext(), ["return_reason"]),
    ],
)
def test_unmet_conditions_are_listed(
    db_session: Session,
    draft: Draft,
    staff: dict[str, Actor],
    start: tuple[str, ApplicationStatus],
    context: TransitionContext,
    fields: list[str],
) -> None:
    code, status = start
    place(draft.application, status)

    with pytest.raises(AppError) as error:
        apply_transition(
            db_session, draft.application, code, allowed_actor(code, draft, staff), context
        )

    assert error.value.code == "application.incomplete"
    assert error.value.details is not None
    assert [detail.field for detail in error.value.details] == fields
    assert draft.application.status == status


def test_history_records_who_moved_the_application(db_session: Session, draft: Draft) -> None:
    owner = owner_of(draft)

    apply_transition(db_session, draft.application, "T01", owner, READY)
    apply_transition(db_session, draft.application, "T02", SYSTEM)

    history = ApplicationRepository(db_session).history(draft.application.id)
    assert [(entry.transition_code, entry.actor_role) for entry in history] == [
        ("T01", "applicant"),
        ("T02", "system"),
    ]
    assert history[0].actor_id == draft.owner.id
    assert history[0].comment == "комментарий"
    assert history[1].actor_id is None
