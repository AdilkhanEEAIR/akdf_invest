from datetime import date, timedelta

from app.modules.assistant.public import ArticleStatus, ArticleText, ArticleTexts, ArticleWrite

GUIDE = "https://example.org/akdf-demo-guide"
GUIDE_TITLE = "Демонстрационная памятка заявителю"
DOCUMENTS_URL = "https://www.akdf.kg/requirements"
DOCUMENTS_TITLE = "Фонд: перечень документов"

NOTARY = ArticleTexts(
    ru=ArticleText(
        question="Нужно ли заверять бизнес-план у нотариуса?",
        answer="Нет, заверять не нужно. Достаточно файла PDF с печатью компании.",
    ),
    ky=ArticleText(
        question="Бизнес-планды нотариуста күбөлөндүрүү керекпи?",
        answer="Жок, күбөлөндүрүүнүн кереги жок. Компаниянын мөөрү бар PDF файл жетиштүү.",
    ),
    en=ArticleText(
        question="Does the business plan have to be notarised?",
        answer="No, it does not. A PDF file with the company stamp is enough.",
    ),
)
COST = ArticleTexts(
    ru=ArticleText(
        question="Сколько стоит подача заявки?",
        answer="Подать заявку на этой платформе можно бесплатно. Предварительная проверка "
        "проекта тоже бесплатна и не требует регистрации.",
    ),
    ky=ArticleText(
        question="Өтүнмө берүү канча турат?",
        answer="Бул платформада өтүнмө берүү акысыз. Долбоорду алдын ала текшерүү да акысыз, "
        "ага катталуу талап кылынбайт.",
    ),
    en=ArticleText(
        question="How much does it cost to submit an application?",
        answer="Applying on this platform is free. The preliminary check of a project is free too "
        "and needs no registration.",
    ),
)
DOCUMENTS = ArticleTexts(
    ru=ArticleText(
        question="Какие документы приложить к заявке?",
        answer="Для отправки нужны бизнес-план в PDF и финансовая модель в XLSX или PDF. "
        "До комитета понадобятся свидетельство о регистрации, устав и финансовая отчётность "
        "за два года и последний квартал. Остальные документы прикладывают по желанию.",
    ),
    ky=ArticleText(
        question="Өтүнмөгө кандай документтерди тиркөө керек?",
        answer="Жөнөтүү үчүн PDF форматындагы бизнес-план жана XLSX же PDF форматындагы "
        "финансылык модель керек. Комитетке чейин каттоо күбөлүгү, устав жана эки жыл менен "
        "акыркы кварталдын финансылык отчету керек болот. Калган документтер каалоо боюнча.",
    ),
    en=ArticleText(
        question="Which documents should be attached to the application?",
        answer="To submit you need a business plan in PDF and a financial model in XLSX or PDF. "
        "Before the committee you will need the registration certificate, the charter and "
        "financial statements for two years and the last quarter. The rest is optional.",
    ),
)
REPLACE_DRAFT = ArticleTexts(
    ru=ArticleText(
        question="Можно ли заменить файл после отправки?",
        answer="Да, если аналитик попросил уточнить этот пункт. Прежняя версия файла сохранится.",
    )
)


def demo_articles(today: date) -> list[ArticleWrite]:
    def published(texts: ArticleTexts, source: tuple[str, str], days_ago: int) -> ArticleWrite:
        return ArticleWrite(
            texts=texts,
            source_title=source[0],
            source_url=source[1],
            checked_on=today - timedelta(days=days_ago),
            status=ArticleStatus.PUBLISHED,
        )

    guide = (GUIDE_TITLE, GUIDE)
    return [
        published(NOTARY, guide, 20),
        published(COST, guide, 220),
        published(DOCUMENTS, (DOCUMENTS_TITLE, DOCUMENTS_URL), 10),
        ArticleWrite(texts=REPLACE_DRAFT),
    ]
