from collections.abc import Iterable
from dataclasses import dataclass

from app.modules.ai.financial_model import (
    COSTS_GROWTH,
    LAUNCH_DELAY_MONTHS,
    REVENUE_DROP,
)
from app.modules.ai.prompts import conclusion_draft as prompt
from app.modules.ai.schemas import (
    ComparisonResult,
    ComparisonRow,
    CompletenessResult,
    DraftPart,
    FinancialModelResult,
    FlowIndicators,
    FormCheck,
)
from app.modules.applications.public import ApplicationFacts

MONTHS = "months"
MONEY = "USD"
UNITS = {MONEY: "USD", "months": "мес.", "jobs": "рабочих мест"}
FIELDS = {
    "requested_amount": ("Запрошено у фонда", MONEY),
    "total_project_cost": ("Стоимость проекта", MONEY),
    "own_contribution": ("Собственный вклад", MONEY),
    "new_jobs_count": ("Новые рабочие места", "jobs"),
    "implementation_months": ("Срок реализации", "months"),
    "investment_term_months": ("Срок инвестиции", "months"),
    "payback_months": ("Окупаемость", "months"),
    "current_annual_revenue": ("Выручка за последний год", MONEY),
    "projected_annual_revenue": ("Плановая годовая выручка", MONEY),
    "projected_annual_net_profit": ("Плановая годовая чистая прибыль", MONEY),
}
TEXTS = {"title": "Название", "description": "Описание", "goals": "Цели"}
SECTIONS = {
    "summary": "резюме",
    "company_team": "компания и команда",
    "product": "продукт или услуга",
    "market": "анализ рынка",
    "competitors": "конкуренты",
    "marketing": "маркетинг и сбыт",
    "technology": "технология производства",
    "cost": "себестоимость",
    "staff": "персонал",
    "investment_plan": "инвестиционный план и смета",
    "financial_plan": "финансовый план",
    "risks": "риски",
}
PLAN_STATES = {"missing": "раздела нет", "partial": "раскрыт частично"}
RISK_LEVELS = {"low": "низкий", "medium": "средний", "high": "высокий"}
SCENARIOS = {
    "revenue_down": f"Выручка на {REVENUE_DROP:.0%} ниже",
    "costs_up": f"Операционные затраты на {COSTS_GROWTH:.0%} выше",
    "late_launch": f"Запуск на {LAUNCH_DELAY_MONTHS} мес. позже",
}


def decimal(value: float, digits: int = 1) -> str:
    text = f"{value:,.{digits}f}"
    if digits:
        text = text.rstrip("0").rstrip(".")
    return text.replace(",", " ").replace(".", ",")


def amount(value: float | str | None, unit: str | None = None) -> str:
    if value is None:
        return "не указано"
    if isinstance(value, str):
        return value
    text = decimal(value, 0 if unit == MONEY else 1)
    return f"{text} {UNITS.get(unit, unit)}" if unit else text


def percent(value: float) -> str:
    return f"{decimal(value)}%"


def _flow(flow: FlowIndicators | None, minimum: float) -> str:
    if flow is None:
        return "не рассчитано"
    if flow.irr_percent is None:
        irr = "доходность не определяется"
    else:
        level = "ниже минимума" if flow.irr_percent < minimum else "не ниже минимума"
        sign = "отрицательная, " if flow.irr_percent < 0 else ""
        irr = f"доходность (IRR) {percent(flow.irr_percent)}, {sign}{level}"
    payback = (
        "вложения не окупаются"
        if flow.payback_months is None
        else f"окупаемость {amount(flow.payback_months, MONTHS)}"
    )
    return f"{irr}, {payback}"


def _labels(fields: Iterable[str]) -> str:
    return ", ".join(FIELDS[field][0] for field in fields)


def _difference(field: str, form: str, other: str, deviation: float | None) -> str:
    text = f"{FIELDS[field][0]}: в форме {form}, {other}"
    return f"{text}, расхождение {percent(abs(deviation))}" if deviation else text


@dataclass(frozen=True)
class RuleLine:
    text: str
    status: str

    def __str__(self) -> str:
        return f"{self.text} ({'не выполнено' if self.status == 'fail' else 'не проверено'})"


@dataclass(frozen=True)
class DraftInput:
    facts: ApplicationFacts
    rules: list[RuleLine]
    comparison: ComparisonResult | None
    risk_band: str | None
    model: FinancialModelResult | None
    completeness: CompletenessResult | None

    def _form(self) -> list[str]:
        values = self.facts.model_dump()
        lines = [f"{label}: {amount(values.get(key))}" for key, label in TEXTS.items()]
        lines += [f"{label}: {amount(values.get(k), unit)}" for k, (label, unit) in FIELDS.items()]
        total = self.facts.total_project_cost
        shares = (
            ("Доля фонда в стоимости проекта", self.facts.requested_amount),
            ("Доля собственного вклада", self.facts.own_contribution),
        )
        if total:
            lines += [
                f"{label}: {percent(value / total * 100)}"
                for label, value in shares
                if value is not None
            ]
        return lines

    def _plan_mismatches(self) -> list[ComparisonRow]:
        rows = self.comparison.rows if self.comparison else []
        return [row for row in rows if row.status == "mismatch" and row.field in FIELDS]

    def _model_mismatches(self) -> list[FormCheck]:
        checks = self.model.form if self.model and self.model.base else []
        return [check for check in checks if check.status == "mismatch"]

    def _model_warnings(self) -> list[str]:
        if self.model is None or self.model.base is None:
            return []
        base, minimum = self.model.base, self.model.minimum_irr_percent
        lines = []
        if base.irr_percent is None:
            lines.append("Доходность по модели не определяется")
        elif base.irr_percent < minimum:
            lines.append(
                f"Доходность (IRR) по модели {percent(base.irr_percent)}, "
                f"это ниже минимума фонда {percent(minimum)}"
            )
        stated = self.facts.payback_months
        if base.payback_months is None:
            lines.append("По модели вложения не окупаются")
        elif stated and base.payback_months > stated:
            lines.append(
                f"Окупаемость по модели {amount(base.payback_months, MONTHS)}, "
                f"это дольше, чем в форме: {amount(stated, MONTHS)}"
            )
        return lines

    def _main(self) -> list[str]:
        lines = [str(rule) for rule in self.rules if rule.status == "fail"]
        lines += self._model_warnings()
        if self.risk_band == "high":
            lines.append("Уровень риска высокий")
        plan = [row.field for row in self._plan_mismatches()]
        model = [check.field for check in self._model_mismatches()]
        lines += [
            f"Форма расходится с {where}: {_labels(fields).lower()}"
            for fields, where in ((plan, "бизнес-планом"), (model, "финансовой моделью"))
            if fields
        ]
        return lines or ["по выполненным проверкам замечаний нет"]

    def _rules(self) -> list[str]:
        passed = sum(rule.status == "pass" for rule in self.rules)
        return [f"Выполнено {passed} из {len(self.rules)}"] + [
            str(rule) for rule in self.rules if rule.status != "pass"
        ]

    def _comparison(self) -> list[str]:
        if self.comparison is None:
            return []
        rows = [row for row in self.comparison.rows if row.field in FIELDS]
        same = [row.field for row in rows if row.status == "match"]
        lost = [row.field for row in rows if row.status == "missing_in_document"]
        lines = [f"Допустимое расхождение: {percent(self.comparison.tolerance_percent)}"]
        if same:
            lines.append(f"Совпадает: {_labels(same)}")
        if lost:
            lines.append(f"Не указано в бизнес-плане: {_labels(lost)}")
        return lines + [
            _difference(
                row.field,
                amount(row.form_value, row.unit),
                f"в бизнес-плане {amount(row.document_value, row.unit)}",
                row.deviation_percent,
            )
            for row in self._plan_mismatches()
        ]

    def _model(self) -> list[str]:
        if self.model is None:
            return []
        if self.model.base is None:
            return ["Показатели рассчитать не удалось"]
        minimum = self.model.minimum_irr_percent
        lines = [
            f"Минимум доходности фонда: {percent(minimum)}",
            f"Основной расчёт: {_flow(self.model.base, minimum)}",
        ]
        lines += [
            f"{SCENARIOS[item.code]}: {_flow(item.result, minimum)}"
            for item in self.model.scenarios
        ]
        return lines + [
            _difference(
                check.field,
                amount(check.form_value, MONEY),
                f"в финансовой модели {amount(check.model_value, MONEY)}",
                check.deviation_percent,
            )
            for check in self._model_mismatches()
        ]

    def _completeness(self) -> list[str]:
        if self.completeness is None:
            return []
        lines = [
            f"Раскрыто полностью: {self.completeness.counts.present} "
            f"из {len(self.completeness.sections)} разделов"
        ]
        lines += [
            f"{SECTIONS[section.code]}: {PLAN_STATES.get(section.status, 'не проверено')}"
            + (f". {section.lacks}" if section.lacks else "")
            for section in self.completeness.sections
            if section.status != "present"
        ]
        return lines

    def user(self) -> str:
        level = RISK_LEVELS.get(self.risk_band, self.risk_band) if self.risk_band else None
        return prompt.build_user(
            [
                ("Главное", self._main()),
                ("Форма заявки", self._form()),
                ("Правила фонда", self._rules()),
                ("Форма и бизнес-план", self._comparison()),
                ("Уровень риска", [level] if level else []),
                ("Финансовая модель", self._model()),
                ("Разделы бизнес-плана", self._completeness()),
            ]
        )

    def missing(self) -> list[DraftPart]:
        parts: dict[DraftPart, object] = {
            "comparison": self.comparison,
            "risk": self.risk_band,
            "financial_model": self.model and self.model.base,
            "completeness": self.completeness,
        }
        return [part for part, value in parts.items() if value is None]
