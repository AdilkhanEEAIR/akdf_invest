from datetime import timedelta
from uuid import UUID

from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import Settings
from app.core.errors import AppError, conflict_error
from app.core.security import (
    create_access_token,
    hash_opaque_token,
    hash_password,
    new_opaque_token,
    timing_equalizer_hash,
    verify_password,
)
from app.modules.audit.public import GUEST, AuditActor, AuditEvent, record
from app.modules.auth.code_check import accept_code, invalid_code
from app.modules.auth.invites import InviteAccept, accept_invite
from app.modules.auth.models import RefreshToken
from app.modules.auth.repository import RefreshTokenRepository
from app.modules.auth.schemas import AuthSession, RegistrationRequest, StaffUserCreate
from app.modules.auth.second_step import (
    ChallengeRead,
    find_challenge,
    finish_connecting,
    has_second_step,
    must_connect,
    open_challenge,
)
from app.modules.organizations.public import OrganizationRead, create_organization, inn_taken
from app.modules.users.public import (
    NewUser,
    UserRead,
    UserRole,
    create_user,
    email_taken,
    expertise_error,
    get_credentials,
    get_credentials_by_id,
    get_user,
    record_login,
    set_password_hash,
)

USER_AGENT_MAX_LENGTH = 300


def _unauthenticated() -> AppError:
    return AppError("auth.unauthenticated", 401)


class AuthService:
    def __init__(self, session: Session, settings: Settings) -> None:
        self.session = session
        self.settings = settings
        self.tokens = RefreshTokenRepository(session)

    def register(self, request: RegistrationRequest, user_agent: str | None) -> AuthSession:
        conflicts = [
            field
            for field, taken in (
                ("user.email", email_taken(self.session, request.user.email)),
                ("organization.inn", inn_taken(self.session, request.organization.inn)),
            )
            if taken
        ]
        if conflicts:
            raise conflict_error(*conflicts)

        organization = create_organization(self.session, request.organization)
        user = create_user(
            self.session,
            NewUser(
                email=request.user.email,
                password_hash=hash_password(request.user.password),
                full_name=request.user.full_name,
                role=UserRole.APPLICANT,
                organization_id=organization.id,
                locale=request.user.locale,
            ),
        )
        session = self._issue_session(user, user_agent, organization)
        self.session.commit()
        return session

    def connect(self, request: InviteAccept, user_agent: str | None) -> AuthSession:
        user, organization = accept_invite(self.session, request)
        session = self._issue_session(user, user_agent, organization)
        self.session.commit()
        return session

    def create_staff_user(self, data: StaffUserCreate) -> UserRead:
        if email_taken(self.session, data.email):
            raise conflict_error("email")
        if error := expertise_error(UserRole(data.role), data.expertise):
            raise error
        user = create_user(
            self.session,
            NewUser(
                email=data.email,
                password_hash=hash_password(data.password),
                full_name=data.full_name,
                role=UserRole(data.role),
                expertise=data.expertise,
                locale=data.locale,
            ),
        )
        self.session.commit()
        return user

    def login(
        self, email: str, password: str, user_agent: str | None
    ) -> AuthSession | ChallengeRead:
        credentials = get_credentials(self.session, email)
        if credentials is None:
            verify_password(timing_equalizer_hash(), password)
            raise self._failed_login(None)
        if not verify_password(credentials.password_hash, password):
            raise self._failed_login(AuditActor(role=credentials.role, user_id=credentials.id))
        if not credentials.is_active:
            raise AppError("auth.account_disabled", 403)

        user = UserRead.model_validate(credentials.model_dump())
        if has_second_step(self.session, user.id):
            challenge = open_challenge(self.session, user.id)
            self.session.commit()
            return challenge
        return self._enter(user, user_agent)

    def login_with_code(self, token: str, code: str, user_agent: str | None) -> AuthSession:
        challenge = find_challenge(self.session, token)
        user = get_user(self.session, challenge.user_id) if challenge else None
        if challenge is None or user is None or not user.is_active:
            raise invalid_code()
        accept_code(self.session, self.settings, user, code)
        challenge.used_at = clock.utc_now()
        return self._enter(user, user_agent)

    def connect_second_step(
        self, user: UserRead, code: str, user_agent: str | None
    ) -> tuple[AuthSession, list[str]]:
        codes = finish_connecting(self.session, self.settings, user, code)
        self.tokens.revoke_all_for_user(user.id, clock.utc_now())
        session = self._issue_session(user, user_agent)
        self.session.commit()
        return session, codes

    def _enter(self, user: UserRead, user_agent: str | None) -> AuthSession:
        record_login(self.session, user.id, clock.utc_now())
        session = self._issue_session(user, user_agent)
        record(
            self.session,
            AuditActor(role=user.role, user_id=user.id),
            AuditEvent("auth.login", "user", user.id),
        )
        self.session.commit()
        return session

    def _failed_login(self, actor: AuditActor | None) -> AppError:
        record(
            self.session,
            actor or GUEST,
            AuditEvent("auth.login_failed", "user", actor.user_id if actor else None),
        )
        self.session.commit()
        return AppError("auth.invalid_credentials", 401)

    def refresh(self, raw_token: str, user_agent: str | None) -> AuthSession:
        now = clock.utc_now()
        token = self.tokens.get_by_hash(hash_opaque_token(raw_token))
        if token is None:
            raise _unauthenticated()
        if token.replaced_by_id is not None:
            self.tokens.revoke_all_for_user(token.user_id, now)
            self.session.commit()
            raise _unauthenticated()
        if not token.is_usable_at(now):
            raise _unauthenticated()

        user = get_user(self.session, token.user_id)
        if user is None or not user.is_active:
            self.tokens.revoke(token, now)
            self.session.commit()
            raise _unauthenticated()

        session = self._issue_session(user, user_agent, replacing=token)
        self.session.commit()
        return session

    def logout(self, raw_token: str) -> None:
        token = self.tokens.get_by_hash(hash_opaque_token(raw_token))
        if token is not None and token.revoked_at is None:
            self.tokens.revoke(token, clock.utc_now())
            user = get_user(self.session, token.user_id)
            record(
                self.session,
                AuditActor(role=user.role if user else "guest", user_id=token.user_id),
                AuditEvent("auth.logout", "user", token.user_id),
            )
            self.session.commit()

    def change_password(
        self, user_id: UUID, current_password: str, new_password: str, user_agent: str | None
    ) -> AuthSession:
        credentials = get_credentials_by_id(self.session, user_id)
        if credentials is None or not verify_password(credentials.password_hash, current_password):
            raise AppError("auth.invalid_credentials", 401)
        set_password_hash(self.session, user_id, hash_password(new_password))
        self.tokens.revoke_all_for_user(user_id, clock.utc_now())
        user = UserRead.model_validate(credentials.model_dump())
        session = self._issue_session(user, user_agent)
        self.session.commit()
        return session

    def _issue_session(
        self,
        user: UserRead,
        user_agent: str | None,
        organization: OrganizationRead | None = None,
        replacing: RefreshToken | None = None,
    ) -> AuthSession:
        now = clock.utc_now()
        raw_token = new_opaque_token()
        expires_at = now + timedelta(days=self.settings.refresh_token_ttl_days)
        token = self.tokens.add(
            RefreshToken(
                user_id=user.id,
                token_hash=hash_opaque_token(raw_token),
                expires_at=expires_at,
                user_agent=user_agent[:USER_AGENT_MAX_LENGTH] if user_agent else None,
            )
        )
        if replacing is not None:
            self.tokens.revoke(replacing, now, replaced_by=token)
        enrol = must_connect(self.session, user)
        access_token = create_access_token(
            user_id=user.id,
            role=user.role,
            organization_id=user.organization_id,
            settings=self.settings,
            enrol=enrol,
        )
        return AuthSession(
            user=user,
            organization=organization,
            access_token=access_token,
            refresh_token=raw_token,
            refresh_expires_at=expires_at,
            second_step_required=enrol,
        )


def revoke_user_sessions(session: Session, user_id: UUID) -> int:
    return RefreshTokenRepository(session).revoke_all_for_user(user_id, clock.utc_now())
