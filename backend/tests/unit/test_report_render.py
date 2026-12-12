from datetime import UTC, date, datetime

from app.modules.reports.render import (
    format_value,
    items_at,
    render_text,
    single_marker,
    strip_table_marker,
    table_path,
)

CONTEXT: dict[str, object] = {
    "finance": {"requested_amount": 400000, "fund_share_percent": 40.5},
    "project": {"title": "Цех", "goals": None},
    "rules": {"rows": [{"code": "R-001"}, {"code": "R-002"}]},
    "ai": {"strengths": ["first", "second"]},
}


def test_values_are_formatted_for_the_report_language() -> None:
    assert format_value(1234567, "ru", "-") == "1 234 567"
    assert format_value(1234567, "en", "-") == "1,234,567"
    assert format_value(40.5, "ru", "-") == "40,5"
    assert format_value(None, "ru", "нет данных") == "нет данных"
    assert format_value([], "ru", "нет данных") == "нет данных"
    assert format_value(date(2026, 12, 13), "ru", "-") == "13.12.2026"
    assert format_value(datetime(2026, 12, 13, 9, 5, tzinfo=UTC), "ru", "-") == "13.12.2026 09:05"
    assert format_value(["a", None], "en", "-") == "a, -"


def test_markers_are_replaced_and_missing_values_are_named() -> None:
    text = "{{project.title}}: {{finance.requested_amount}} USD, {{project.goals}}, {{x.y}}"

    assert render_text(text, CONTEXT, "ru", "нет данных") == (
        "Цех: 400 000 USD, нет данных, нет данных"
    )
    assert render_text("{{code}}", CONTEXT, "ru", "-", {"code": "R-005"}) == "R-005"


def test_table_markers_point_to_lists() -> None:
    assert table_path("{{#rules.rows}}{{code}}") == "rules.rows"
    assert table_path("{{code}}") is None
    assert strip_table_marker("{{ #rules.rows }}{{code}}") == "{{code}}"
    assert [item["code"] for item in items_at(CONTEXT, "rules.rows")] == ["R-001", "R-002"]
    assert items_at(CONTEXT, "ai.strengths") == [{"text": "first"}, {"text": "second"}]
    assert items_at(CONTEXT, "project.title") == []
    assert single_marker(" {{finance.requested_amount}} ") == "finance.requested_amount"
    assert single_marker("{{a}} and {{b}}") is None
