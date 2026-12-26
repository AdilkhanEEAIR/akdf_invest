from datetime import date
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

RuleKind = Literal[
    "value_in_list",
    "ratio_max_percent",
    "ratio_min_percent",
    "number_max",
    "number_min",
    "no_flags_set",
]
DocumentKind = Literal[
    "business_plan", "financial_model", "registration_certificate", "charter", "other"
]

LIST_PARAMETER_KINDS = frozenset({"value_in_list", "no_flags_set"})
INPUT_COUNT = {
    "value_in_list": 1,
    "ratio_max_percent": 2,
    "ratio_min_percent": 2,
    "number_max": 1,
    "number_min": 1,
    "no_flags_set": 1,
}


class RuleDefinition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(pattern=r"^R-\d{3}$")
    kind: RuleKind
    severity: Literal["blocking", "warning"]
    inputs: list[str] = Field(min_length=1)
    parameter: str
    enabled: bool = True


StageStatus = Literal["in_review", "committee"]


class StageNames(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ru: str = Field(min_length=1, max_length=80)
    ky: str = Field(min_length=1, max_length=80)
    en: str = Field(min_length=1, max_length=80)


class ReviewStageConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(pattern=r"^[a-z0-9_]{1,30}$")
    names: StageNames
    status: StageStatus
    working_days: int = Field(ge=1, le=60)


def default_review_route() -> list[ReviewStageConfig]:
    stages = [
        ("screening", "Первичный отбор", "Алгачкы тандоо", "Screening", "in_review", 5),
        ("concept", "Концепция", "Концепция", "Concept", "in_review", 10),
        ("appraisal", "Экспертиза", "Экспертиза", "Appraisal", "in_review", 20),
        ("committee", "Комитет", "Комитет", "Committee", "committee", 5),
    ]
    return [
        ReviewStageConfig(
            code=code,
            names=StageNames(ru=ru, ky=ky, en=en),
            status="in_review" if status == "in_review" else "committee",
            working_days=days,
        )
        for code, ru, ky, en, status, days in stages
    ]


def check_review_route(route: list[ReviewStageConfig]) -> None:
    codes = [stage.code for stage in route]
    if len(codes) != len(set(codes)):
        msg = "review stage codes must be unique"
        raise ValueError(msg)
    if not any(stage.status == "in_review" for stage in route):
        msg = "the review route needs at least one in_review stage"
        raise ValueError(msg)
    committees = [index for index, stage in enumerate(route) if stage.status == "committee"]
    if len(committees) != 1 or committees[0] != len(route) - 1:
        msg = "the review route needs exactly one committee stage, and it must be the last"
        raise ValueError(msg)


ExpertiseKind = Literal["legal", "risk", "valuation"]
SecondStepRole = Literal["analyst", "board", "expert", "admin"]


class VotingConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quorum: int = Field(ge=1, le=50)


class FundProfileConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    currency: str = Field(pattern=r"^[A-Z]{3}$")
    decision_deadline_months: int = Field(ge=1, le=24)
    deadline_warning_days: int = Field(ge=1, le=60)
    required_document_kinds: list[DocumentKind]
    comparison_tolerance_percent: float = Field(ge=0, le=100)
    portfolio_signal_threshold_percent: float = Field(ge=0, le=100)
    parameters: dict[str, list[str] | float]
    rules: list[RuleDefinition] = Field(min_length=1)
    required_expertise: list[ExpertiseKind] = Field(default_factory=list, max_length=3)
    review_route: list[ReviewStageConfig] = Field(default_factory=default_review_route)
    holidays: list[date] = Field(default_factory=list)
    voting: VotingConfig | None = None
    utc_offset_hours: int = Field(default=6, ge=-12, le=14)
    second_step_roles: list[SecondStepRole] = Field(default_factory=list, max_length=4)

    @model_validator(mode="after")
    def _route_and_calendar_are_consistent(self) -> Self:
        check_review_route(self.review_route)
        if len(self.required_expertise) != len(set(self.required_expertise)):
            msg = "required expertise must not repeat"
            raise ValueError(msg)
        if len(self.second_step_roles) != len(set(self.second_step_roles)):
            msg = "second step roles must not repeat"
            raise ValueError(msg)
        if len(self.holidays) != len(set(self.holidays)):
            msg = "holidays must not repeat"
            raise ValueError(msg)
        return self

    @model_validator(mode="after")
    def _rules_match_parameters(self) -> Self:
        codes = [rule.code for rule in self.rules]
        if len(codes) != len(set(codes)):
            msg = "rule codes must be unique"
            raise ValueError(msg)
        for rule in self.rules:
            if rule.parameter not in self.parameters:
                msg = f"{rule.code}: unknown parameter {rule.parameter}"
                raise ValueError(msg)
            value = self.parameters[rule.parameter]
            expects_list = rule.kind in LIST_PARAMETER_KINDS
            if expects_list != isinstance(value, list):
                kind = "a list" if expects_list else "a number"
                msg = f"{rule.code}: parameter {rule.parameter} must be {kind}"
                raise ValueError(msg)
            if len(rule.inputs) != INPUT_COUNT[rule.kind]:
                msg = f"{rule.code}: {rule.kind} needs {INPUT_COUNT[rule.kind]} inputs"
                raise ValueError(msg)
        return self


class RulesTextItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    title: str = Field(min_length=1)
    body: str = Field(min_length=1)


class RulesText(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ru: list[RulesTextItem] = Field(min_length=1)
    ky: list[RulesTextItem] = Field(min_length=1)
    en: list[RulesTextItem] = Field(min_length=1)

    @model_validator(mode="after")
    def _same_items_in_every_language(self) -> Self:
        ids = [item.id for item in self.ru]
        if [item.id for item in self.ky] != ids or [item.id for item in self.en] != ids:
            msg = "every language must list the same conditions in the same order"
            raise ValueError(msg)
        return self
