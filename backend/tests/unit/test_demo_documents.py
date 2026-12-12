import io

from pypdf import PdfReader

from app.demo.documents import PlanFigures, files_for, source_plan
from app.demo.pdf import build_pdf, build_scan_pdf, parse_source
from app.modules.documents.extraction import read_pages
from app.modules.documents.models import DocumentKind
from app.modules.documents.validation import XLSX, check_file

FIGURES = PlanFigures(
    title="Storage facility",
    company="Chui Garden LLC",
    total_cost=1_000_000,
    requested=400_000,
    own=600_000,
    jobs=25,
    revenue=900_000,
    profit=150_000,
    payback_months=48,
    term_months=60,
)


def test_the_pdf_writer_produces_readable_text_on_several_pages() -> None:
    paragraphs = [f"Paragraph {number} about (fruit) and costs." for number in range(80)]

    content = build_pdf("Long plan", [("Section", paragraphs)])

    pages = read_pages(content)
    assert len(pages) > 1
    assert pages[0].startswith("Long plan")
    assert "Paragraph 79 about (fruit) and costs." in "\n".join(pages)
    assert len(PdfReader(io.BytesIO(content)).pages) == len(pages)


def test_the_scan_sample_has_no_text_layer() -> None:
    assert [page.strip() for page in read_pages(build_scan_pdf(3))] == ["", "", ""]


def test_sources_keep_the_numbers_that_the_demo_needs() -> None:
    fruit = "\n".join(read_pages(source_plan("fruit-processing")))
    hydro = "\n".join(read_pages(source_plan("small-hydro")))
    fun = "\n".join(read_pages(source_plan("entertainment-centre")))

    assert "400,000 USD" in fruit
    assert "25 new permanent jobs" in fruit
    assert "520,000 USD" in hydro
    assert "40 new permanent jobs" in hydro
    assert "slot machines" in fun


def test_generated_files_pass_the_upload_checks() -> None:
    plan, model = files_for(FIGURES, None)

    assert plan.kind == "business_plan"
    assert check_file(DocumentKind.BUSINESS_PLAN, plan.filename, plan.content) == "application/pdf"
    assert check_file(DocumentKind.FINANCIAL_MODEL, model.filename, model.content) == XLSX
    assert "Storage facility" in read_pages(plan.content)[0]


def test_parse_source_reads_title_sections_and_paragraphs() -> None:
    title, sections = parse_source(
        "# Title\n\n## One\nfirst line\nsecond line\n\nnext\n## Two\nlast\n"
    )

    assert title == "Title"
    assert sections == [("One", ["first line second line", "next"]), ("Two", ["last"])]
