from dataclasses import dataclass
from pathlib import Path

from app.demo.pdf import build_pdf, build_scan_pdf, parse_source
from app.demo.xlsx import build_xlsx

SOURCES_DIR = Path(__file__).resolve().parents[2] / "demo" / "sources"
YEARS = 3


@dataclass(frozen=True)
class PlanFigures:
    title: str
    company: str
    total_cost: int
    requested: int
    own: int
    jobs: int
    revenue: int
    profit: int
    payback_months: int
    term_months: int


@dataclass(frozen=True)
class DemoFile:
    kind: str
    filename: str
    content: bytes


def _money(value: int) -> str:
    return f"{value:,} USD"


def generic_plan(figures: PlanFigures) -> bytes:
    share = round(figures.requested / figures.total_cost * 100, 1)
    return build_pdf(
        f"{figures.title}: Business Plan",
        [
            (
                "1. Summary",
                [
                    f"{figures.company} plans the project '{figures.title}'. The total project "
                    f"cost is {_money(figures.total_cost)}. The company asks the fund for "
                    f"{_money(figures.requested)} and contributes {_money(figures.own)} of its "
                    f"own funds. The project creates {figures.jobs} new permanent jobs.",
                    "All names and figures in this document are synthetic and were prepared only "
                    "to demonstrate the AKDF Invest prototype.",
                ],
            ),
            (
                "2. Investment and financing",
                [
                    f"Total project cost: {_money(figures.total_cost)}. Requested from the fund: "
                    f"{_money(figures.requested)}. Own contribution: {_money(figures.own)}. The "
                    f"fund share is {share} percent. The investment term is "
                    f"{figures.term_months} months.",
                ],
            ),
            (
                "3. Financial forecast",
                [
                    f"Projected annual revenue is {_money(figures.revenue)}. Projected annual net "
                    f"profit is {_money(figures.profit)}. The payback period is "
                    f"{figures.payback_months} months.",
                ],
            ),
        ],
    )


def source_plan(name: str) -> bytes:
    title, sections = parse_source((SOURCES_DIR / f"{name}.txt").read_text(encoding="utf-8"))
    return build_pdf(title, sections)


def financial_model(figures: PlanFigures) -> bytes:
    growth = [0.6, 0.85, 1.0]
    rows: list[list[str | int | float]] = [
        ["Indicator", *[f"Year {year}" for year in range(1, YEARS + 1)]]
    ]
    rows.append(["Revenue, USD", *[round(figures.revenue * rate) for rate in growth]])
    rows.append(["Net profit, USD", *[round(figures.profit * rate) for rate in growth]])
    rows.append(["Jobs", *[figures.jobs for _ in growth]])
    rows.append(["Investment, USD", figures.total_cost, 0, 0])
    return build_xlsx(rows)


def files_for(figures: PlanFigures, source: str | None) -> list[DemoFile]:
    plan = source_plan(source) if source else generic_plan(figures)
    return [
        DemoFile("business_plan", "business-plan.pdf", plan),
        DemoFile("financial_model", "financial-model.xlsx", financial_model(figures)),
    ]


def committee_files(figures: PlanFigures) -> list[DemoFile]:
    note = "Fictional document for the demo. It does not describe a real company."
    return [
        DemoFile(
            "financial_statements",
            "financial-statements.pdf",
            build_pdf(
                f"Financial statements: {figures.title}",
                [
                    ("Notice", [note]),
                    (
                        "Results",
                        [
                            f"Revenue for the last year: {_money(figures.revenue // 3)}.",
                            f"Net profit for the last year: {_money(figures.profit // 3)}.",
                        ],
                    ),
                ],
            ),
        ),
        DemoFile(
            "registration_certificate",
            "registration-certificate.pdf",
            build_pdf("Registration certificate", [("Notice", [note])]),
        ),
        DemoFile("charter", "charter.pdf", build_pdf("Charter", [("Notice", [note])])),
    ]


def write_samples(output: Path) -> list[Path]:
    output.mkdir(parents=True, exist_ok=True)
    written = []
    for source in sorted(SOURCES_DIR.glob("*.txt")):
        path = output / f"{source.stem}.pdf"
        path.write_bytes(source_plan(source.stem))
        written.append(path)
    scan = output / "scan-without-text.pdf"
    scan.write_bytes(build_scan_pdf())
    written.append(scan)
    model = output / "financial-model.xlsx"
    model.write_bytes(
        financial_model(
            PlanFigures(
                "Sample", "Sample LLC", 1_000_000, 400_000, 600_000, 25, 900_000, 150_000, 48, 60
            )
        )
    )
    written.append(model)
    return written
