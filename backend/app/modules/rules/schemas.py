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
