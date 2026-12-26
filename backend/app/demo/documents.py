from dataclasses import dataclass
from datetime import date
from pathlib import Path

from app.demo.financial import ModelKind, broken_model, healthy_model, weak_model
from app.demo.pdf import build_pdf, build_scan_pdf, parse_source
from app.demo.statements import STATEMENTS

SAMPLE_DAY = date(2026, 12, 1)
SOURCES_DIR = Path(__file__).resolve().parents[2] / "demo" / "sources"
MODEL_SAMPLES: tuple[tuple[str, ModelKind], ...] = (
    ("financial-model.xlsx", "healthy"),
    ("financial-model-weak.xlsx", "weak"),
    ("financial-model-with-errors.xlsx", "broken"),
)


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


def financial_model(figures: PlanFigures, kind: ModelKind = "healthy") -> bytes:
    match kind:
        case "weak":
            return weak_model()
        case "broken":
            return broken_model()
        case "healthy":
            return healthy_model(figures.total_cost, figures.revenue, figures.profit)


def files_for(
    figures: PlanFigures, source: str | None, model: ModelKind = "healthy"
) -> list[DemoFile]:
    plan = source_plan(source) if source else generic_plan(figures)
    return [
        DemoFile("business_plan", "business-plan.pdf", plan),
        DemoFile("financial_model", "financial-model.xlsx", financial_model(figures, model)),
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
    figures = PlanFigures(
        "Sample", "Sample LLC", 1_000_000, 400_000, 600_000, 25, 900_000, 150_000, 48, 60
    )
    for name, kind in MODEL_SAMPLES:
        path = output / name
        path.write_bytes(financial_model(figures, kind))
        written.append(path)
    for name, build in STATEMENTS.values():
        path = output / name
        path.write_bytes(build(SAMPLE_DAY))
        written.append(path)
    return written
