from collections.abc import Callable, Iterator
from contextlib import ExitStack
from typing import Literal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.modules.auth.public import AuthService, StaffUserCreate
from app.modules.rules.models import FundProfile
from app.modules.users.public import Expertise
from tests.api.auth_helpers import CLIENT, PASSWORD, register

StaffRole = Literal["analyst", "board", "expert", "admin"]
StaffLogin = Callable[[StaffRole, str], TestClient]


@pytest.fixture
def applicant(client: TestClient) -> TestClient:
    register(client)
    return client


@pytest.fixture
def staff_login(app: FastAPI, db_session: Session, settings: Settings) -> Iterator[StaffLogin]:
    with ExitStack() as stack:

        def login(role: StaffRole, email: str) -> TestClient:
            AuthService(db_session, settings).create_staff_user(
                StaffUserCreate(
                    email=email,
                    password=PASSWORD,
                    full_name=f"Сотрудник {role}",
                    role=role,
                    expertise=Expertise.LEGAL if role == "expert" else None,
                )
            )
            staff_client = stack.enter_context(TestClient(app))
            response = staff_client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": PASSWORD},
                headers=CLIENT,
            )
            assert response.status_code == 200
            return staff_client

        yield login


@pytest.fixture
def analyst(staff_login: StaffLogin) -> TestClient:
    return staff_login("analyst", "analyst@example.test")


@pytest.fixture
def board(staff_login: StaffLogin) -> TestClient:
    return staff_login("board", "board@example.test")


@pytest.fixture
def admin(staff_login: StaffLogin) -> TestClient:
    return staff_login("admin", "admin@example.test")


@pytest.fixture
def expert(staff_login: StaffLogin) -> TestClient:
    return staff_login("expert", "expert@example.test")


@pytest.fixture
def members(staff_login: StaffLogin) -> list[TestClient]:
    return [staff_login("board", f"board{number}@example.test") for number in range(1, 6)]


@pytest.fixture
def voting(db_session: Session) -> None:
    profile = db_session.scalars(select(FundProfile).where(FundProfile.is_active)).one()
    profile.config = profile.config | {"voting": {"quorum": 3}}
    db_session.commit()
