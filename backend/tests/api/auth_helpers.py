from datetime import date
from typing import Any

from fastapi.testclient import TestClient

from tests.factories import BISHKEK_REGION_ID

CLIENT = {"X-Requested-With": "akdf-web"}
PASSWORD = "correct-horse-battery"
FOUNDERS = [{"full_name": "Токтогулова Асель", "share_percent": 100, "is_beneficiary": True}]


def registration(email: str = "owner@example.test", inn: str = "01234567890123") -> dict[str, Any]:
    return {
        "user": {"email": email, "password": PASSWORD, "full_name": "Асель Токтогулова"},
        "organization": {
            "legal_name": "ОсОО «Ала-Тоо Агро»",
            "legal_form": "llc",
            "inn": inn,
            "registration_date": date(2019, 3, 14).isoformat(),
            "region_id": str(BISHKEK_REGION_ID),
            "address": "Бишкек, ул. Примерная, 1",
            "director_full_name": "Токтогулова Асель",
            "contact_phone": "+996555000111",
            "contact_email": "office@example.test",
            "employees_count": 25,
        },
    }


def register(client: TestClient, **overrides: str) -> None:
    response = client.post("/api/v1/auth/register", json=registration(**overrides), headers=CLIENT)
    assert response.status_code == 201
    owners = client.patch("/api/v1/organizations/me", json={"founders": FOUNDERS}, headers=CLIENT)
    assert owners.status_code == 200
