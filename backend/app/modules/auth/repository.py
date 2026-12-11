from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.auth.models import RefreshToken


class RefreshTokenRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def add(self, token: RefreshToken) -> RefreshToken:
        self.session.add(token)
        self.session.flush()
        return token

    def get_by_hash(self, token_hash: str) -> RefreshToken | None:
        query = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        return self.session.scalars(query).first()

    def revoke(
        self, token: RefreshToken, at: datetime, replaced_by: RefreshToken | None = None
    ) -> None:
        token.revoked_at = at
        token.replaced_by_id = replaced_by.id if replaced_by else None
        self.session.flush()

    def revoke_all_for_user(self, user_id: UUID, at: datetime) -> int:
        query = select(RefreshToken).where(
            RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None)
        )
        active = list(self.session.scalars(query))
        for token in active:
            token.revoked_at = at
        self.session.flush()
        return len(active)
