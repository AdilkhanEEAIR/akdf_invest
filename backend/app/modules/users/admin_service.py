from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, ErrorDetail
from app.core.pagination import PageParams
from app.modules.users.models import Expertise, User, UserRole
from app.modules.users.schemas import UserRead


class UserFilters(BaseModel):
    q: str | None = Field(default=None, max_length=100)
    role: UserRole | None = None
    is_active: bool | None = None


class UserChange(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    role: UserRole | None = None
    expertise: Expertise | None = None
    is_active: bool | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=150)


def expertise_error(role: UserRole, expertise: Expertise | None) -> AppError | None:
    if (role == UserRole.EXPERT) == (expertise is not None):
        return None
    code = "required" if role == UserRole.EXPERT else "not_allowed"
    return AppError(
        "validation.failed",
        422,
        details=[ErrorDetail(field="expertise", code=code, message=code)],
    )


def list_users(
    session: Session, filters: UserFilters, pagination: PageParams
) -> tuple[list[UserRead], int]:
    query = select(User)
    if filters.q:
        needle = filters.q.casefold()
        matching = [
            user_id
            for user_id, email, full_name in session.execute(
                select(User.id, User.email, User.full_name)
            )
            if needle in email.casefold() or needle in full_name.casefold()
        ]
        query = query.where(User.id.in_(matching))
    if filters.role:
        query = query.where(User.role == filters.role.value)
    if filters.is_active is not None:
        query = query.where(User.is_active.is_(filters.is_active))
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.scalars(
        query.order_by(User.created_at.desc()).offset(pagination.offset).limit(pagination.page_size)
    )
    return [UserRead.model_validate(row) for row in rows], total


def change_user(session: Session, user_id: UUID, change: UserChange) -> tuple[UserRead, UserRead]:
    user = session.get(User, user_id)
    if user is None:
        raise AppError("resource.not_found", 404)
    before = UserRead.model_validate(user)
    if change.role is not None and (change.role == UserRole.APPLICANT) != (
        before.role == UserRole.APPLICANT
    ):
        raise AppError("validation.failed", 422)
    role = change.role or before.role
    expertise = change.expertise or (before.expertise if role == UserRole.EXPERT else None)
    if error := expertise_error(role, expertise):
        raise error
    user.expertise = expertise
    for name, value in change.model_dump(exclude_unset=True, exclude={"expertise"}).items():
        if value is not None:
            setattr(user, name, value)
    session.flush()
    return before, UserRead.model_validate(user)
