from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.i18n.translator import Locale, negotiate_locale
from app.core.rate_limit import PRECHECK_RULE, rate_limited
from app.modules.rules import public_service
from app.modules.rules.engine import EvaluationResult
from app.modules.rules.public_service import (
    FundConditions,
    PrecheckRequest,
    RegionItem,
    SectorItem,
)

router = APIRouter(tags=["rules"])

DbSession = Annotated[Session, Depends(get_session)]


def request_locale(request: Request) -> Locale:
    return negotiate_locale(request.headers.get("accept-language"))


RequestLocale = Annotated[Locale, Depends(request_locale)]


class SectorList(BaseModel):
    items: list[SectorItem]


class RegionList(BaseModel):
    items: list[RegionItem]


@router.get("/references/sectors")
def list_sectors(session: DbSession) -> SectorList:
    return SectorList(items=public_service.sectors(session))


@router.get("/references/regions")
def list_regions(session: DbSession) -> RegionList:
    return RegionList(items=public_service.regions(session))


@router.get("/fund/conditions")
def fund_conditions(session: DbSession, locale: RequestLocale) -> FundConditions:
    return public_service.fund_conditions(session, locale)


@router.post("/precheck", dependencies=[Depends(rate_limited(PRECHECK_RULE))])
def precheck(
    payload: PrecheckRequest, session: DbSession, locale: RequestLocale
) -> EvaluationResult:
    return public_service.precheck(session, payload, locale)
