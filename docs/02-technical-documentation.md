# AKDF Invest: техническая документация

Документ отвечает на вопрос «как устроено и как делать». Что и зачем делаем, описано в [01-product-context-and-requirements.md](01-product-context-and-requirements.md). В каком порядке и какими коммитами, описано в [03-delivery-plan.md](03-delivery-plan.md).

Дата проверки версий, идентификаторов моделей и лимитов: **2026-12-11**. Источники: реестры npm и PyPI, официальная документация провайдеров.

## 1. Обзор архитектуры

Система состоит из двух приложений в одном репозитории:

- **frontend**: Next.js (App Router), отдаёт интерфейс и проксирует запросы `/api/*` на бэкенд, чтобы браузер работал с одним источником.
- **backend**: один сервис FastAPI, модульный монолит. Внутри него же работает исполнитель фоновых задач, модули `ai` и `scoring`.

Хранилища: реляционная база (SQLite в разработке, PostgreSQL при размещении) и каталог файлов на диске. Внешние зависимости только одни: бесплатные API языковых моделей.

```mermaid
flowchart LR
    applicant([Заявитель])
    analyst([Аналитик])
    board([Член правления])
    admin([Администратор])
    guest([Гость])

    subgraph system [AKDF Invest]
        fe[frontend<br/>Next.js]
        be[backend<br/>FastAPI, модульный монолит]
        worker[Исполнитель задач<br/>в процессе backend]
        db[(База данных<br/>SQLite или PostgreSQL)]
        files[(Файлы<br/>документы, отчёты, модель)]
    end

    subgraph llm [Бесплатные API языковых моделей]
        gemini[Google AI Studio]
        groq[Groq]
        openrouter[OpenRouter]
        off[Cerebras, Mistral<br/>выключены по умолчанию]
    end

    guest --> fe
    applicant --> fe
    analyst --> fe
    board --> fe
    admin --> fe
    fe -->|/api/v1, cookie| be
    be --> db
    be --> files
    worker --> db
    worker --> files
    worker -->|LLM Gateway| gemini
    worker -->|LLM Gateway| groq
    worker -->|LLM Gateway| openrouter
    worker -.-> off
```

Поток заявки: заявитель заполняет мастер, бэкенд сохраняет черновик. После подачи создаётся фоновая задача автоматической проверки. Модуль `rules` проверяет заявку кодом. Документы разбираются в текст, затем задачи модуля `ai` через шлюз извлекают показатели, сверяют, пишут резюме. Модуль `scoring` считает оценку риска. Аналитик видит всё в карточке, модуль `reports` формирует файлы, член правления принимает решение, модуль `portfolio` ведёт одобренный проект.

## 2. Архитектурные решения

### ADR-001. Модульный монолит

- **Контекст.** Один разработчик, 12 дней, нулевой бюджет. Нужны чёткие границы, чтобы ИИ и модель риска можно было вынести позже.
- **Решение.** Один сервис FastAPI, разделённый на модули `auth`, `users`, `organizations`, `applications`, `documents`, `rules`, `ai`, `scoring`, `reports`, `portfolio`, `assistant`, `audit`, `admin`. Внутри модуля слои `router → service → repository`. Модули общаются только через файл `public.py` другого модуля и через события ядра.
- **Альтернативы.** Микросервисы: лишняя инфраструктура и сетевые сбои при одном разработчике. Монолит без границ: быстро превращается в клубок, ИИ не вынести.
- **Последствия.** Один процесс, одна база, простое размещение. Границы проверяются тестом архитектуры. Вынос `ai` и `scoring` сводится к замене реализации их `public.py` на сетевого клиента.

### ADR-002. Feature-Sliced Design на Next.js App Router

- **Контекст.** Нужна предсказуемая структура фронтенда. FSD требует слой `pages`, а Next.js считает папку `pages` маршрутизатором Pages Router.
- **Решение.** Маршруты Next.js лежат в `frontend/app/` в корне приложения и содержат только тонкие файлы, которые импортируют страницы из FSD. Слои FSD лежат в `frontend/src/`: `app`, `pages`, `widgets`, `features`, `entities`, `shared`. В корне `frontend/` создаётся пустая папка `pages/` с файлом `README.md`: при наличии корневой `pages/` Next.js не трактует `src/pages` как маршрутизатор. Это рекомендация официального руководства FSD для Next.js.
- **Альтернативы.** Переименовать слой `pages` в `views`: расходится с требованием и с терминологией FSD. Положить маршруты в `src/app`: смешиваются маршруты Next.js и слой `app` FSD.
- **Последствия.** Маршрутный файл не содержит логики. Направление импортов проверяется линтером `eslint-plugin-boundaries`.

### ADR-003. SQLite в разработке, совместимость с PostgreSQL

- **Контекст.** Разработка должна запускаться без установки сервера базы. При размещении диск бесплатных площадок не постоянный, там нужна PostgreSQL.
- **Решение.** SQLAlchemy 2 с переносимыми типами. В разработке SQLite в режиме WAL, при размещении PostgreSQL через драйвер `psycopg`. Правила совместимости в разделе 6.1. Миграции Alembic с `render_as_batch=True`.
- **Альтернативы.** Только PostgreSQL: сложнее старт и показ без интернета. Только SQLite: нет пути к размещению.
- **Последствия.** Нельзя использовать типы и функции одной СУБД. Миграции прогоняются на PostgreSQL перед размещением.

### ADR-004. Фоновые задачи через таблицу в базе

- **Контекст.** Разбор документов, вызовы ИИ и генерация файлов длятся от секунд до минут. Redis и внешние брокеры запрещены условиями проекта.
- **Решение.** Таблица `jobs` и исполнитель, который раз в 2 секунды забирает одну задачу атомарным обновлением строки. По умолчанию исполнитель работает потоком внутри процесса API, его можно запустить отдельным процессом. Повторы с нарастающей задержкой, ключ идемпотентности, возврат зависших задач.
- **Альтернативы.** `BackgroundTasks` FastAPI: задачи теряются при перезапуске, нет повторов. Celery, RQ, Dramatiq: требуют брокер.
- **Последствия.** Один исполнитель и последовательное выполнение. Для прототипа это плюс: вызовы ИИ не превышают лимиты запросов в минуту. Пропускная способность ограничена, для роста достаточно PostgreSQL и нескольких исполнителей с `FOR UPDATE SKIP LOCKED`.

### ADR-005. LLM Gateway с несколькими бесплатными провайдерами

- **Контекст.** Бюджет на ИИ равен нулю. Бесплатные тарифы ограничены и нестабильны: на дату проверки у Mistral бесплатного доступа к API нет, у Cerebras только пробные 30 дней с привязкой карты.
- **Решение.** Единый внутренний интерфейс `LLMGateway`. За ним адаптеры пяти провайдеров, цепочки резервирования по типу задачи, учёт лимитов, кэш по хэшу входа, проверка вывода схемой Pydantic, провайдер-заглушка. Модели, лимиты и порядок лежат в файле `backend/config/llm.toml`. Mistral и Cerebras реализованы, но выключены по умолчанию.
- **Альтернативы.** Один провайдер: система падает при исчерпании лимита. Готовая библиотека маршрутизации (LiteLLM и подобные): тяжёлая зависимость, меньше контроля над лимитами и журналом, нечего показать как собственную инженерную работу.
- **Последствия.** Четыре из пяти адаптеров используют один и тот же формат OpenAI Chat Completions, поэтому сводятся к общему базовому классу и настройкам. Идентификаторы моделей нужно перепроверять перед показом.

### ADR-006. Аутентификация: токены в cookie, один источник

- **Контекст.** Фронтенд и бэкенд могут быть размещены на разных доменах. Токен в `localStorage` доступен скриптам, сторонние cookie блокируются браузерами.
- **Решение.** Next.js проксирует `/api/*` на бэкенд, поэтому браузер видит один источник. Токен доступа: JWT (HS256) на 15 минут в cookie `akdf_access`. Токен обновления: случайная строка на 14 дней в cookie `akdf_refresh`, в базе хранится только её хэш, при каждом обновлении токен заменяется. Обе cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Пароли хэшируются Argon2id.
- **Альтернативы.** Сессии в базе без JWT: лишний запрос к базе на каждый вызов. Bearer-токен в памяти браузера: теряется при перезагрузке, сложнее серверная отрисовка. Сторонний сервис входа: внешняя зависимость и лимиты.
- **Последствия.** Нужна защита от CSRF: `SameSite=Lax`, проверка заголовка `Origin` и обязательный заголовок `X-Requested-With` для изменяющих запросов. Отзыв доступа вступает в силу не позже чем через 15 минут.

### ADR-007. Библиотека интерфейса: shadcn/ui и Tailwind CSS

- **Контекст.** Нужны доступные компоненты, нейтральное собственное оформление без фирменного стиля фонда, совместимость с FSD.
- **Решение.** Компоненты shadcn/ui на примитивах Radix UI, стили Tailwind CSS 4, иконки `lucide-react`. Код компонентов копируется в `src/shared/ui` и принадлежит проекту.
- **Альтернативы.** MUI, Ant Design, Mantine: готовый узнаваемый вид, тяжёлые пакеты, стили сложнее подчинить собственной теме. Собственные компоненты с нуля: не укладывается в 12 дней, риск по доступности.
- **Последствия.** Нет зависимости от версии библиотеки компонентов, доступность клавиатуры и ролей даёт Radix. Компоненты добавляются по мере надобности, каждый новый проходит проверку владельца как обычный код.

### ADR-008. Синхронный доступ к базе

- **Контекст.** FastAPI поддерживает асинхронные и синхронные обработчики. SQLite не даёт выигрыша от асинхронности, а асинхронный код сложнее читать и тестировать.
- **Решение.** Синхронные сессии SQLAlchemy и синхронные обработчики (`def`), которые FastAPI выполняет в пуле потоков. HTTP-вызовы провайдеров идут из исполнителя задач синхронным клиентом `httpx2`.
- **Альтернативы.** Полностью асинхронный стек с `aiosqlite` и `asyncpg`: больше кода и ловушек при том же результате на нагрузке прототипа.
- **Последствия.** Проще код и отладка. Единственный потоковый ответ (помощник) не используется: помощник отвечает целым сообщением.

### ADR-009. Версии инструментов и менеджеры пакетов

- **Контекст.** Версии должны быть проверены, а не взяты из памяти. Самые свежие мажорные версии не всегда совместимы между собой.
- **Решение.** Версии из таблицы раздела 3.1. TypeScript берётся ветки 6.0, а не 7.0: `typescript-eslint` 8.75.0 объявляет поддержку `typescript <6.1.0`. Python 3.13 и Node.js 24 LTS: они установлены у владельца и поддерживаются всеми зависимостями. Менеджеры пакетов: `uv` для бэкенда, `pnpm` для фронтенда. Файлы блокировки хранятся в репозитории.
- **Альтернативы.** TypeScript 7.0: линтер с проверкой типов не поддерживает. Python 3.15 и Node.js 26: требуют переустановки без выгоды для проекта. `pip` и `npm`: медленнее, слабее воспроизводимость.
- **Последствия.** При выходе `typescript-eslint` с поддержкой TypeScript 7 версия поднимается отдельным коммитом `build`.

### ADR-010. Модель риска: логистическая регрессия

- **Контекст.** Оценка должна объясняться вкладом каждого признака. Данные синтетические, сложная модель не даст настоящего выигрыша.
- **Решение.** Основная модель: логистическая регрессия scikit-learn на стандартизованных признаках. Вклад признака равен произведению коэффициента на стандартизованное значение, сумма вкладов и свободного члена точно даёт оценку. Градиентный бустинг обучается рядом как ориентир качества, его метрики записываются в карточку модели.
- **Альтернативы.** Бустинг с SHAP: лишняя тяжёлая зависимость и приближённое объяснение. Правила вручную: это уже делает модуль `rules`.
- **Последствия.** Объяснение точное и дешёвое. Нелинейные связи модель не ловит, это записано в ограничениях карточки модели.

### ADR-011. Работа с документами

- **Контекст.** Нужно извлекать текст из PDF и формировать Excel, меморандум и презентацию по шаблонам.
- **Решение.** `pypdf` для текста PDF (чистый Python, лицензия BSD), `openpyxl` для Excel, `python-pptx` для презентаций, `python-docx` для меморандума. Шаблоны лежат в `backend/templates/<код профиля фонда>/`, подстановка идёт по меткам вида `{{application.title}}`.
- **Альтернативы.** PyMuPDF: быстрее, но лицензия AGPL. Меморандум в PDF: нужен движок вёрстки и шрифты, файл нельзя поправить руками перед правлением.
- **Последствия.** PDF без текстового слоя не разбирается. Распознавание сканов вне рамок проекта.

### ADR-012. Графики и карта

- **Контекст.** Нужны диаграмма вкладов признаков, графики портфеля и карта проектов.
- **Решение.** `recharts` для графиков, `leaflet` с `react-leaflet` для карты на плитках OpenStreetMap с отметками по координатам регионов из справочника. Если плитки не загрузились, показывается таблица по регионам.
- **Альтернативы.** MapLibre GL: тяжелее и требует источник векторных плиток. Собственная SVG-карта: нужен набор границ и время на отрисовку.
- **Последствия.** Карта требует интернет, запасной вид работает без него. Обязательно указание авторства OpenStreetMap.

## 3. Структура репозитория

```text
akdf-invest/
├── CLAUDE.md                      правила работы и порядок дня
├── README.md                      запуск, оговорка о прототипе (день 2)
├── .gitignore                     окружение, базы, файлы, сборки (день 2)
├── .gitattributes                 окончания строк LF в репозитории и рабочей копии (день 2)
├── .editorconfig                  кодировка, отступы и окончания строк в редакторе (день 2)
├── .github/workflows/ci.yml       линтеры и тесты (день 3)
├── docs/
│   ├── 01-product-context-and-requirements.md
│   ├── 02-technical-documentation.md
│   └── 03-delivery-plan.md
├── backend/
│   ├── pyproject.toml             зависимости, настройки ruff, mypy, pytest
│   ├── uv.lock                    блокировка зависимостей
│   ├── .python-version            версия Python для uv
│   ├── alembic.ini
│   ├── .env.example               образец переменных окружения без значений секретов
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/              миграции
│   ├── config/
│   │   └── llm.toml               провайдеры, модели, лимиты, цепочки
│   ├── templates/
│   │   └── default/               шаблоны профиля фонда: export.xlsx, memorandum.docx,
│   │                              presentation.pptx, mapping.toml
│   ├── demo/
│   │   ├── sources/               тексты синтетических бизнес-планов
│   │   ├── fonts/                 шрифт для сборки PDF
│   │   └── stub_responses/        ответы провайдера-заглушки
│   ├── app/
│   │   ├── main.py                фабрика приложения, подключение модулей
│   │   ├── worker.py              запуск исполнителя задач отдельным процессом
│   │   ├── cli.py                 команды: create-user, seed, train-risk-model, build-demo-documents
│   │   ├── core/
│   │   │   ├── config.py          настройки из переменных окружения
│   │   │   ├── db.py              движок, сессия, базовый класс моделей, типы
│   │   │   ├── errors.py          исключения приложения и формат ошибки
│   │   │   ├── health.py          маршруты /health и /health/ready
│   │   │   ├── logging.py         структурированные логи
│   │   │   ├── request_context.py идентификатор запроса, текущий пользователь
│   │   │   ├── security.py        хэш паролей, токены
│   │   │   ├── pagination.py      параметры и ответ постраничного вывода
│   │   │   ├── events.py          события внутри процесса
│   │   │   ├── rate_limit.py      ограничение частоты запросов
│   │   │   ├── storage.py         хранилище файлов
│   │   │   ├── i18n/              тексты бэкенда: ru.json, ky.json, en.json
│   │   │   └── jobs/              модель задачи, очередь, исполнитель, реестр обработчиков
│   │   └── modules/
│   │       └── <module>/
│   │           ├── router.py      маршруты HTTP
│   │           ├── service.py     бизнес-логика
│   │           ├── repository.py  запросы к базе
│   │           ├── models.py      таблицы SQLAlchemy
│   │           ├── schemas.py     схемы Pydantic запросов и ответов
│   │           ├── public.py      единственная точка входа для других модулей
│   │           └── ...            файлы модуля: state_machine.py, evaluators.py,
│   │                              gateway.py, adapters/, prompts/, handlers.py
│   ├── tests/
│   │   ├── conftest.py            база для тестов, клиент, фабрики
│   │   ├── unit/                  правила, автомат, шлюз, модель риска
│   │   ├── api/                   маршруты и права
│   │   └── architecture/          проверка границ модулей
│   └── var/                       не в репозитории: база, файлы, модели
└── frontend/
    ├── package.json
    ├── pnpm-lock.yaml
    ├── next.config.ts             прокси /api, next-intl
    ├── proxy.ts                   язык в адресе, переход на вход без сессии
    ├── tsconfig.json              строгий режим
    ├── eslint.config.mjs          правила, границы слоёв
    ├── vitest.config.ts
    ├── playwright.config.ts
    ├── components.json            настройки shadcn/ui
    ├── messages/                  переводы: ru.json, ky.json, en.json
    ├── app/                       только маршруты Next.js
    │   └── [locale]/
    │       ├── layout.tsx
    │       ├── (public)/          главная, precheck, results
    │       ├── (auth)/            login, register, password
    │       ├── applicant/
    │       ├── analyst/
    │       ├── board/
    │       ├── admin/
    │       └── profile/
    ├── pages/
    │   └── README.md              пустая папка, см. ADR-002
    ├── src/
    │   ├── app/                   слой app: провайдеры, глобальные стили
    │   ├── pages/                 слой pages: сборка страниц из виджетов
    │   ├── widgets/
    │   ├── features/
    │   ├── entities/
    │   └── shared/                api, ui, lib, config, i18n
    └── e2e/                       сквозные тесты Playwright
```

### 3.1. Версии

| Инструмент | Версия | Примечание |
|---|---|---|
| Node.js | 24 LTS | У владельца 24.22.3. Новейшая LTS на дату проверки 26.15.0, Next.js требует `>=20.9.0` |
| pnpm | 10.x | У владельца 10.16.1 |
| Next.js | 16.5.1 | App Router. Создание файла `AGENTS.md` при запуске отключено в `next.config.ts` (`agentRules`, `experimental.agentUpgrade`) |
| React, React DOM | 19.3.1 | |
| TypeScript | 6.0.3 | В npm `latest` 7.0.2, причина выбора в ADR-009 |
| `@types/react`, `@types/react-dom` | 19.3.3, 19.3.0 | Типы React |
| `@types/node` | 24.x | Типы Node.js под версию 24 LTS |
| TanStack Query | 5.108.7 | `@tanstack/react-query` |
| React Hook Form | 7.93.0 | |
| Zod | 4.6.7 | |
| `@hookform/resolvers` | 7.0.13 | |
| next-intl | 4.17.2 | Поддерживает Next.js 16 |
| Tailwind CSS, `@tailwindcss/postcss` | 4.3.5 | Подключение через PostCSS, тема в `src/app/styles/globals.css` |
| PostCSS | 8.5.x | Нужен `@tailwindcss/postcss` |
| shadcn (CLI) | 4.24.1 | Запускается через `pnpm dlx` и в зависимости не входит. Используется только для просмотра кода компонента: `pnpm dlx shadcn@4.24.1 add <имя> --dry-run --view`. Код переносится в `src/shared/ui` вручную, импорт `cn` заменяется на `@/shared/lib`, компонент добавляется в `src/shared/ui/index.ts`. Запись файлов командой `add` не используется: с путями FSD версия 4.24.1 подставляет импорт из npm-пакета `cn` и устанавливает этот посторонний пакет. `components.json` хранит выбранный стиль и нужен для запуска команды |
| radix-ui | 1.8.4 | |
| lucide-react | 1.90.0 | |
| class-variance-authority | 0.7.1 | Варианты компонентов |
| clsx, tailwind-merge | 2.1.1, 3.7.x | Функция `cn` в `shared/lib`: склейка классов без конфликтов Tailwind |
| recharts | 3.11.3 | С дня 9 |
| leaflet, react-leaflet | 1.9.4, 5.0.0 | С дня 11 |
| ESLint | 10.16.0 | Плагины внутри `eslint-config-next` (`react`, `import`, `jsx-a11y`) пока объявляют поддержку до ESLint 9. Проверено при установке: их правила срабатывают. Если плагин сломается, ESLint опускается до 9.x отдельным коммитом `build` |
| eslint-config-next | 16.5.1 | |
| typescript-eslint | 8.75.0 | |
| eslint-plugin-boundaries | 7.4.5 | Границы слоёв FSD |
| Prettier | 3.10.2 | |
| Vitest | 5.1.2 | |
| Vite | 8.4.2 | Нужен Vitest как обязательная внешняя зависимость |
| jsdom | 31.2.0 | Среда браузера для тестов компонентов |
| `@testing-library/dom` | 10.4.2 | Обязательная зависимость `@testing-library/react` |
| `@testing-library/react` | 16.3.3 | |
| msw | 3.0.10 | Подмена API в тестах |
| `@playwright/test` | 1.66.0 | С дня 12 |
| Python | 3.13 | У владельца 3.13.7. Новейшая ветка 3.15, scikit-learn требует `>=3.12` |
| uv | 0.11.x | У владельца 0.11.28 |
| FastAPI | 0.167.0 | |
| Uvicorn | 0.56.0 | |
| Pydantic | 2.14.4 | |
| pydantic-settings | 2.16.4 | |
| SQLAlchemy | 2.1.10 | |
| Alembic | 1.20.1 | |
| psycopg | 3.3.10 | Только для PostgreSQL |
| python-multipart | 0.0.34 | Загрузка файлов |
| PyJWT | 2.15.1 | |
| argon2-cffi | 25.1.0 | |
| httpx2 | 2.18.1 | Вызовы провайдеров, тестовый клиент FastAPI. Продолжение `httpx` от команды Pydantic: Starlette 1.10 считает связку с `httpx` устаревшей и выдаёт предупреждение |
| structlog | 26.1.0 | |
| pypdf | 7.3.1 | С дня 7 |
| openpyxl | 3.1.5 | С дня 10 |
| python-pptx | 1.0.2 | С дня 10 |
| python-docx | 1.2.0 | С дня 10 |
| scikit-learn | 1.10.0 | С дня 9 |
| numpy | 2.5.5 | С дня 9 |
| joblib | 1.6.0 | С дня 9 |
| reportlab | 5.1.3 | Только разработка: сборка демо-PDF |
| ruff | 0.17.7 | |
| mypy | 2.4.1 | Строгий режим |
| pytest, pytest-cov | 9.2.0, 7.1.0 | |

Точные версии фиксируются файлами блокировки в день установки. Если на день установки вышла более новая стабильная версия без несовместимостей, берётся она, таблица обновляется тем же коммитом. Зависимость, которой нет в таблице, добавляется только после записи в ADR или согласования с владельцем.

## 4. Фронтенд

### 4.1. Слои и слайсы FSD

| Слой | Назначение | Слайсы |
|---|---|---|
| `app` | Инициализация: провайдеры запросов, переводов, сессии, глобальные стили | Без слайсов: `providers`, `styles` |
| `pages` | Сборка страницы из виджетов и возможностей, без собственной логики | `home`, `precheck`, `public-results`, `login`, `register`, `password-forgot`, `password-reset`, `profile`, `applicant-overview`, `application-edit`, `applicant-application`, `company-profile`, `analyst-pipeline`, `analyst-applications`, `analyst-application`, `analyst-comparison`, `analyst-reports`, `analyst-portfolio`, `portfolio-project`, `board-queue`, `board-application`, `board-portfolio`, `admin-users`, `admin-fund-profile`, `admin-references`, `admin-ai`, `admin-audit`, `forbidden`, `not-found` |
| `widgets` | Крупные самостоятельные блоки интерфейса | `app-header`, `app-footer`, `cabinet-sidebar`, `notifications-bell`, `fund-conditions`, `application-pipeline`, `application-table`, `application-card`, `status-timeline`, `rule-results`, `ai-analysis-panel`, `comparison-table`, `risk-score-panel`, `reports-panel`, `decision-queue`, `portfolio-dashboard`, `portfolio-map`, `assistant-widget` |
| `features` | Действия пользователя | `auth`, `locale-switch`, `precheck-form`, `application-wizard`, `application-withdraw`, `application-assign`, `application-filters`, `info-request`, `comment-add`, `conclusion-edit`, `send-to-committee`, `decision-make`, `document-upload`, `ai-analysis-run`, `risk-score-recalculate`, `report-generate`, `portfolio-metrics-edit`, `portfolio-exit`, `assistant-chat`, `user-manage`, `fund-profile-edit`, `reference-manage`, `company-edit`, `profile-edit` |
| `entities` | Бизнес-сущности: типы, схемы, запросы, простые представления | `session`, `user`, `organization`, `application`, `document`, `fund-profile`, `reference`, `rule-evaluation`, `info-request`, `comment`, `conclusion`, `decision`, `ai-analysis`, `risk-score`, `report`, `job`, `portfolio-project`, `notification`, `llm-provider`, `audit-entry` |
| `shared` | Код без знания о предметной области | Сегменты `api`, `ui`, `lib`, `config`, `i18n` |

Внутри слайса сегменты: `ui` (компоненты), `model` (схемы Zod, типы, хуки состояния), `api` (запросы и ключи TanStack Query), `lib` (вспомогательные функции). Наружу слайс отдаёт только то, что перечислено в его `index.ts`.

### 4.2. Правила импортов

1. Импорт разрешён только сверху вниз: `app → pages → widgets → features → entities → shared`.
2. Слайсы одного слоя не импортируют друг друга. Если двум сущностям нужна связь, она собирается слоем выше. Исключение по правилам FSD: сегменты `shared` (`ui`, `lib`, `api`, `config`, `i18n`) могут импортировать друг друга через `index.ts`.
3. Импорт из слайса идёт только через его `index.ts`, без обращения к внутренним файлам.
4. Маршрутные файлы `frontend/app/**` импортируют только из `src/pages` и `src/app`.
5. Псевдоним путей: `@/` указывает на `frontend/src/`.

Правила 1–4 проверяет `eslint-plugin-boundaries`. Нарушение ломает линтер.

### 4.3. Маршруты

Маршрутный файл содержит только импорт страницы и её экспорт:

```tsx
import { AnalystPipelinePage } from "@/pages/analyst-pipeline";

export default AnalystPipelinePage;
```

| Маршрут | Слайс `pages` | Экран из документа 01 |
|---|---|---|
| `/[locale]` | `home` | P-01 |
| `/[locale]/precheck` | `precheck` | P-02 |
| `/[locale]/results` | `public-results` | P-03 |
| `/[locale]/login` | `login` | P-04 |
| `/[locale]/register` | `register` | P-05 |
| `/[locale]/password/forgot` | `password-forgot` | P-06 |
| `/[locale]/password/reset` | `password-reset` | P-07 |
| `/[locale]/profile` | `profile` | A-05 |
| `/[locale]/applicant` | `applicant-overview` | A-01 |
| `/[locale]/applicant/applications/[id]/edit` | `application-edit` | A-02 |
| `/[locale]/applicant/applications/[id]` | `applicant-application` | A-03 |
| `/[locale]/applicant/company` | `company-profile` | A-04 |
| `/[locale]/analyst/pipeline` | `analyst-pipeline` | N-01 |
| `/[locale]/analyst/applications` | `analyst-applications` | N-02 |
| `/[locale]/analyst/applications/[id]` | `analyst-application` | N-03 |
| `/[locale]/analyst/applications/[id]/compare` | `analyst-comparison` | N-04 |
| `/[locale]/analyst/applications/[id]/reports` | `analyst-reports` | N-05 |
| `/[locale]/analyst/portfolio` | `analyst-portfolio` | N-06 |
| `/[locale]/analyst/portfolio/[id]` | `portfolio-project` | N-07 |
| `/[locale]/board/queue` | `board-queue` | B-01 |
| `/[locale]/board/applications/[id]` | `board-application` | B-02 |
| `/[locale]/board/portfolio` | `board-portfolio` | B-03 |
| `/[locale]/admin/users` | `admin-users` | D-01 |
| `/[locale]/admin/fund-profile` | `admin-fund-profile` | D-02 |
| `/[locale]/admin/references` | `admin-references` | D-03 |
| `/[locale]/admin/ai` | `admin-ai` | D-04 |
| `/[locale]/admin/audit` | `admin-audit` | D-05 |

Роль члена правления называется `board`, поэтому доска заявок аналитика называется `pipeline`. Слово `board` в коде означает только роль.

### 4.4. Работа с данными

- Единственная точка сетевых вызовов: `shared/api/client.ts`. Он добавляет префикс `/api/v1`, отправляет cookie, ставит заголовок `X-Requested-With: akdf-web`, разбирает ошибку в тип `ApiError` с полями `status`, `code`, `message`, `details`, `requestId`.
- При ответе 401 клиент один раз вызывает `POST /auth/refresh` и повторяет запрос. При повторном 401 сессия очищается и выполняется переход на вход.
- Серверное состояние хранится только в TanStack Query. Ключи запросов объявлены в `entities/<slice>/api/keys.ts`. После изменяющего запроса обновляются связанные ключи.
- Ответ сервера проверяется схемой Zod в `entities/<slice>/model/schema.ts`. Типы сущностей выводятся из схем, вручную не дублируются.
- Состояние интерфейса (открытая вкладка, фильтры, страница списка) хранится в параметрах адреса. Глобального хранилища состояния нет.
- Ход фоновой задачи отслеживается опросом `GET /jobs/{id}` раз в 2 секунды до итогового статуса.

### 4.5. Формы

- React Hook Form со схемой Zod через `zodResolver`. Схема шага мастера лежит в `features/application-wizard/model/`.
- Проверка на клиенте повторяет раздел 8 документа 01. Окончательная проверка всегда на сервере.
- Ошибка сервера `validation.failed` раскладывается по полям по `details[].field`. Ошибка без поля показывается над формой.
- Автосохранение мастера: изменения отправляются через 1500 мс после остановки ввода запросом `PATCH /applications/{id}` с номером версии. Ответ 409 `application.version_conflict` показывает предложение обновить страницу.

### 4.6. Обработка ошибок

| Ситуация | Поведение |
|---|---|
| 401 после неудачного обновления сессии | Переход на `/login` с параметром возврата |
| 403 | Экран «Нет доступа» слайса `forbidden` |
| 404 | Экран слайса `not-found` |
| 409, 422 в форме | Ошибки у полей или над формой |
| 429 | Сообщение «слишком много запросов», повтор через время из `Retry-After` |
| 5xx, сеть | Блок ошибки с кнопкой «Повторить» и идентификатором запроса |
| Ошибка отрисовки | Граница ошибок `error.tsx` уровня кабинета |

Текст сообщения берётся из переводов по коду ошибки: ключ `errors.<code>`. Поле `message` ответа используется только как запасной вариант.

### 4.7. Локализация

- Библиотека next-intl, языки `ru` (по умолчанию), `ky`, `en`. Язык всегда присутствует в адресе.
- Переводы лежат в `frontend/messages/<locale>.json`, ключи сгруппированы по слайсам: `pages.home.title`, `features.auth.login.submit`, `errors.auth.invalid_credentials`.
- Строк интерфейса в компонентах нет. Даты, числа и суммы форматируются средствами next-intl.
- Названия отраслей и регионов приходят с сервера на трёх языках, клиент выбирает нужное поле.
- Объяснения правил, тексты уведомлений и подписи в отчётах формирует бэкенд по заголовку `Accept-Language` из своих файлов `core/i18n`.
- Полнота ключей проверяется тестом: набор ключей `ky` и `en` равен набору `ru`, пустых строк нет.
- Настройка лежит в `src/shared/i18n`: `routing.ts` (языки, префикс в адресе, cookie), `navigation.ts` (локализованные `Link`, `redirect`, `usePathname`, `useRouter`), `request.ts` (загрузка переводов на сервере), `app-config.ts` (типы: ключи переводов проверяются TypeScript по `ru.json`).
- Язык запроса сервер берёт из корневого параметра маршрута через `next/root-params`. Корневой макет находится в `app/[locale]/layout.tsx`, отдельного `app/layout.tsx` нет.
- Адрес без языка перенаправляется `proxy.ts`: сначала на язык из cookie `NEXT_LOCALE`, иначе на язык браузера, иначе на `ru`. Cookie живёт один год, поэтому выбор сохраняется между сеансами (FR-152). По умолчанию в next-intl 4 это cookie сеанса.
- `proxy.ts` импортирует только `src/shared/i18n/routing.ts`, а не `index.ts`: публичный API тянет серверную конфигурацию next-intl, которая не собирается в окружении proxy.
- Переводы подключаются в коде через псевдоним `@messages/*`. В тестах компонент оборачивается в `NextIntlClientProvider` с нужным языком и файлом переводов.

### 4.8. Защита маршрутов по ролям

1. `proxy.ts` (так в Next.js 16 называется файл промежуточной обработки запросов) определяет язык и перенаправляет на `/login`, если маршрут кабинета открыт без cookie `akdf_access`.
2. Серверный `layout.tsx` каждого кабинета запрашивает `GET /auth/me` с cookie запроса. Если роль не подходит, отрисовывается страница `forbidden`.
3. На клиенте сессия доступна через сущность `session`. Элементы действий скрываются по роли, но это только удобство.
4. Источник истины всегда бэкенд: каждый маршрут API проверяет роль и принадлежность объекта.

| Раздел | Допустимые роли |
|---|---|
| `(public)`, `(auth)` | все, включая гостя |
| `/applicant/**` | `applicant` |
| `/analyst/**` | `analyst` |
| `/board/**` | `board` |
| `/admin/**` | `admin` |
| `/profile` | любая роль после входа |

## 5. Бэкенд

### 5.1. Модули

| Модуль | Ответственность | Таблицы |
|---|---|---|
| `auth` | Регистрация, вход, обновление сессии, выход, восстановление доступа, зависимости проверки ролей | `refresh_tokens`, `password_reset_tokens` |
| `users` | Пользователи, профиль, уведомления | `users`, `notifications` |
| `organizations` | Компании заявителей | `organizations` |
| `rules` | Профиль фонда, справочники, движок правил, предварительная проверка | `fund_profiles`, `sectors`, `regions`, `rule_evaluations` |
| `applications` | Заявки, конечный автомат, история, запросы уточнений, комментарии, заключение, решение | `applications`, `application_status_history`, `info_requests`, `comments`, `conclusions`, `decisions` |
| `documents` | Загрузка, проверка, хранение, извлечение текста | `documents`, `document_texts` |
| `ai` | Шлюз, адаптеры, лимиты, кэш, журнал, задачи анализа | `ai_analyses`, `llm_calls`, `llm_cache`, `llm_usage_windows`, `llm_provider_states` |
| `scoring` | Набор данных, обучение, оценка риска, объяснение | `risk_models`, `risk_scores` |
| `reports` | Excel, меморандум, презентация | `generated_reports` |
| `portfolio` | Проекты портфеля, план и факт, сигналы, сводка | `portfolio_projects`, `portfolio_metrics` |
| `assistant` | Помощник по условиям фонда | нет |
| `audit` | Журнал действий | `audit_log` |
| `admin` | Маршруты администратора поверх публичных интерфейсов других модулей | нет |

Таблица `jobs` принадлежит ядру (`core/jobs`), а не модулю.

### 5.2. Слои

| Слой | Файл | Что можно | Что нельзя |
|---|---|---|---|
| Маршруты | `router.py` | Разбор запроса, проверка роли через зависимости, вызов сервиса, сборка ответа | Запросы к базе, бизнес-правила |
| Сервис | `service.py` | Бизнес-логика, транзакция, вызов публичных интерфейсов других модулей, события, журнал действий | Объекты запроса и ответа FastAPI |
| Хранилище | `repository.py` | Запросы SQLAlchemy к таблицам своего модуля | Бизнес-правила, таблицы чужих модулей |

Транзакция открывается на запрос и фиксируется в сервисе. Исполнитель задач открывает транзакцию на задачу.

### 5.3. Зависимости между модулями

Другой модуль доступен только через его `public.py`. Таблица показывает, кто кого может вызывать.

| Модуль | Вызывает |
|---|---|
| `auth` | `users`, `organizations`, `audit` |
| `users` | `audit` |
| `organizations` | `audit` |
| `rules` | `audit` |
| `applications` | `rules`, `organizations`, `users`, `audit` |
| `documents` | `applications`, `audit` |
| `ai` | `applications`, `documents`, `rules` |
| `scoring` | `applications`, `rules` |
| `reports` | `applications`, `rules`, `ai`, `scoring`, `documents`, `audit` |
| `portfolio` | `applications`, `rules`, `audit` |
| `assistant` | `ai`, `rules` |
| `audit` | никого |
| `admin` | `users`, `rules`, `ai`, `audit` |

Циклов нет. Связи в обратную сторону идут через события ядра (`core/events.py`), которые вызываются синхронно внутри той же транзакции:

| Событие | Кто публикует | Кто подписан | Что делает подписчик |
|---|---|---|---|
| `ApplicationSubmitted` | `applications` | `ai` | Ставит задачи анализа, если текст бизнес-плана уже извлечён |
| `PrescreeningCompleted` | `applications` | `scoring` | Ставит задачу оценки риска |
| `ApplicationApproved` | `applications` | `portfolio` | Создаёт проект портфеля |
| `ApplicationWithdrawn` | `applications` | `core/jobs` | Отменяет незавершённые задачи заявки |
| `DocumentTextExtracted` | `documents` | `ai` | Ставит задачи анализа, если заявка уже подана |

Проверка обязательных документов при подаче: модуль `applications` объявляет в `public.py` протокол `AttachedDocumentsProvider`, модуль `documents` регистрирует его реализацию при запуске. Так `applications` не импортирует `documents`.

Границы проверяет тест `tests/architecture`: он разбирает импорты и падает, если модуль импортирует из чужого модуля что-либо кроме `public`, или если связь не входит в таблицу.

### 5.4. Обработка ошибок

Сервисы выбрасывают исключения-наследники `AppError` из `core/errors.py`. Один обработчик превращает их в ответ. Необработанное исключение логируется с идентификатором запроса и возвращается как `internal.error` без подробностей.

Единый формат ответа об ошибке:

```json
{
  "error": {
    "code": "application.invalid_transition",
    "message": "Переход из статуса committee в статус in_review недопустим",
    "details": [
      { "field": "requested_amount", "code": "greater_than_total", "message": "..." }
    ],
    "request_id": "0f6c1c5e-7c1b-4a53-9a44-4f1f6d0d2a11"
  }
}
```

`details` присутствует только у ошибок проверки. `message` приходит на языке заголовка `Accept-Language` (`ru`, `ky` или `en`, по умолчанию `ru`), выбранный язык возвращается в заголовке `Content-Language`. Тексты сообщений лежат в `app/core/i18n/<locale>.json` под ключами `errors.<code>`.

| Код | HTTP | Когда |
|---|---|---|
| `auth.unauthenticated` | 401 | Нет действующего токена доступа |
| `auth.invalid_credentials` | 401 | Неверный email или пароль |
| `auth.account_disabled` | 403 | Пользователь заблокирован |
| `auth.forbidden` | 403 | Роль или владение не позволяют действие |
| `auth.csrf_failed` | 403 | Нет заголовка `X-Requested-With` или чужой `Origin` |
| `auth.token_invalid` | 400 | Ссылка восстановления неверна или просрочена |
| `resource.not_found` | 404 | Объект не найден или недоступен заявителю, а также несуществующий маршрут |
| `http.method_not_allowed` | 405 | Маршрут существует, но не принимает этот метод |
| `http.error` | по исходной ошибке | Прочие ошибки HTTP уровня фреймворка, для которых нет отдельного кода |
| `resource.conflict` | 409 | Нарушение уникальности: email, ИНН, код справочника |
| `validation.failed` | 422 | Ошибка проверки входных данных |
| `application.invalid_transition` | 409 | Переход не разрешён автоматом |
| `application.not_editable` | 409 | Изменение заявки не в `draft` |
| `application.version_conflict` | 409 | Номер версии устарел |
| `application.incomplete` | 422 | Подача без обязательных полей или документов |
| `document.type_not_allowed` | 415 | Тип файла не разрешён |
| `document.too_large` | 413 | Файл больше предела |
| `rate_limit.exceeded` | 429 | Превышена частота запросов |
| `ai.unavailable` | 503 | Все провайдеры цепочки отказали |
| `report.not_ready` | 409 | Файл отчёта ещё формируется |
| `internal.error` | 500 | Необработанная ошибка |

## 6. Модель данных

### 6.1. Правила совместимости SQLite и PostgreSQL

1. Первичный ключ: тип `Uuid` SQLAlchemy, значение создаётся в приложении. Автоинкремента нет.
2. Строковые перечисления хранятся как `String` с ограничением `CHECK`. Родной тип `ENUM` не используется.
3. Время хранится в UTC через собственный тип `UtcDateTime` в `core/db.py`: на входе приводит к UTC, на выходе возвращает значение с часовым поясом.
4. Деньги: `BigInteger`, целые единицы валюты профиля фонда. Тип `Numeric` для денег не используется.
5. JSON: общий тип `JSON`. Запросы по содержимому JSON не пишутся, фильтрация только по обычным колонкам.
6. Булевы значения: `Boolean`. Сравнение строк без учёта регистра: значение приводится к нижнему регистру при записи (email) или через `lower()` в запросе.
7. Имена ограничений задаются соглашением об именовании в метаданных, чтобы миграции были одинаковыми на обеих СУБД.
8. Функции и синтаксис одной СУБД не используются. Исключение одно: блокировка строки задачи в PostgreSQL, она включается по имени диалекта.
9. SQLite открывается с `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.

Все таблицы, кроме указанных отдельно, имеют колонки `id Uuid PK`, `created_at UtcDateTime NOT NULL`. Колонка `updated_at` есть у таблиц, строки которых изменяются.

### 6.2. ER-диаграмма

```mermaid
erDiagram
    organizations ||--o{ users : "сотрудники"
    organizations ||--o{ applications : "подаёт"
    users ||--o{ refresh_tokens : "сессии"
    users ||--o{ password_reset_tokens : "восстановление"
    users ||--o{ notifications : "получает"
    fund_profiles ||--o{ applications : "правила"
    fund_profiles ||--o{ rule_evaluations : "версия"
    sectors ||--o{ applications : "отрасль"
    regions ||--o{ applications : "регион"
    regions ||--o{ organizations : "регион"
    applications ||--o{ application_status_history : "история"
    applications ||--o{ info_requests : "запросы"
    applications ||--o{ comments : "комментарии"
    applications ||--o| conclusions : "заключение"
    applications ||--o| decisions : "решение"
    applications ||--o{ documents : "документы"
    documents ||--o| document_texts : "текст"
    applications ||--o{ rule_evaluations : "проверки"
    applications ||--o{ ai_analyses : "анализ"
    applications ||--o{ risk_scores : "оценки"
    risk_models ||--o{ risk_scores : "версия"
    applications ||--o{ generated_reports : "файлы"
    applications ||--o| portfolio_projects : "проект"
    portfolio_projects ||--o{ portfolio_metrics : "план и факт"
    applications ||--o{ jobs : "задачи"
    applications ||--o{ llm_calls : "вызовы"
    users ||--o{ audit_log : "действия"
```

### 6.3. Таблицы

**`users`**

| Поле | Тип | Ограничения |
|---|---|---|
| `email` | String(254) | NOT NULL, уникален, нижний регистр |
| `password_hash` | String(255) | NOT NULL |
| `full_name` | String(150) | NOT NULL |
| `role` | String(20) | NOT NULL, CHECK: `applicant`, `analyst`, `board`, `admin` |
| `organization_id` | Uuid | FK `organizations.id`, NULL для сотрудников фонда, NOT NULL для `applicant` (проверка в сервисе) |
| `locale` | String(2) | NOT NULL, по умолчанию `ru`, CHECK: `ru`, `ky`, `en` |
| `is_active` | Boolean | NOT NULL, по умолчанию true |
| `last_login_at` | UtcDateTime | NULL |
| `updated_at` | UtcDateTime | NOT NULL |

Индексы: уникальный по `email`, по `role`, по `organization_id`.

**`organizations`**

| Поле | Тип | Ограничения |
|---|---|---|
| `legal_name` | String(200) | NOT NULL |
| `legal_form` | String(20) | NOT NULL, CHECK: `llc`, `jsc_open`, `jsc_closed`, `cooperative`, `other` |
| `inn` | String(14) | NOT NULL, уникален |
| `registration_date` | Date | NOT NULL |
| `country_code` | String(2) | NOT NULL |
| `region_id` | Uuid | FK `regions.id`, NOT NULL |
| `address` | String(300) | NOT NULL |
| `director_full_name` | String(150) | NOT NULL |
| `contact_phone` | String(20) | NOT NULL |
| `contact_email` | String(254) | NOT NULL |
| `employees_count` | Integer | NOT NULL, CHECK `>= 0` |
| `website` | String(300) | NULL |
| `updated_at` | UtcDateTime | NOT NULL |

Индексы: уникальный по `inn`.

**`refresh_tokens`**

| Поле | Тип | Ограничения |
|---|---|---|
| `user_id` | Uuid | FK `users.id`, NOT NULL |
| `token_hash` | String(64) | NOT NULL, уникален, SHA-256 от токена |
| `expires_at` | UtcDateTime | NOT NULL |
| `revoked_at` | UtcDateTime | NULL |
| `replaced_by_id` | Uuid | FK `refresh_tokens.id`, NULL |
| `user_agent` | String(300) | NULL |

Индексы: уникальный по `token_hash`, по `user_id`.

**`password_reset_tokens`**

| Поле | Тип | Ограничения |
|---|---|---|
| `user_id` | Uuid | FK `users.id`, NOT NULL |
| `token_hash` | String(64) | NOT NULL, уникален |
| `expires_at` | UtcDateTime | NOT NULL |
| `used_at` | UtcDateTime | NULL |

**`notifications`**

| Поле | Тип | Ограничения |
|---|---|---|
| `user_id` | Uuid | FK `users.id`, NOT NULL |
| `type` | String(50) | NOT NULL, значения из раздела 8.3 |
| `application_id` | Uuid | FK `applications.id`, NULL |
| `params` | JSON | NOT NULL, по умолчанию `{}` |
| `is_read` | Boolean | NOT NULL, по умолчанию false |

Индексы: по (`user_id`, `is_read`, `created_at`).

**`fund_profiles`**

| Поле | Тип | Ограничения |
|---|---|---|
| `code` | String(50) | NOT NULL, уникален, по умолчанию `default` |
| `name` | String(200) | NOT NULL |
| `is_active` | Boolean | NOT NULL. Активен ровно один профиль (проверка в сервисе) |
| `version` | Integer | NOT NULL, по умолчанию 1, растёт при каждом сохранении |
| `config` | JSON | NOT NULL, структура в разделе 12.1 |
| `rules_text` | JSON | NOT NULL, условия фонда по языкам: `{"ru": [...], "ky": [...], "en": [...]}`, каждый пункт имеет `id`, `title`, `body` |
| `updated_by_id` | Uuid | FK `users.id`, NULL |
| `updated_at` | UtcDateTime | NOT NULL |

**`sectors`**

| Поле | Тип | Ограничения |
|---|---|---|
| `code` | String(50) | NOT NULL, уникален |
| `name_ru`, `name_ky`, `name_en` | String(150) | NOT NULL |
| `is_active` | Boolean | NOT NULL, по умолчанию true |
| `updated_at` | UtcDateTime | NOT NULL |

**`regions`**

| Поле | Тип | Ограничения |
|---|---|---|
| `code` | String(50) | NOT NULL, уникален |
| `name_ru`, `name_ky`, `name_en` | String(150) | NOT NULL |
| `latitude`, `longitude` | Float | NOT NULL |
| `is_active` | Boolean | NOT NULL, по умолчанию true |
| `updated_at` | UtcDateTime | NOT NULL |

**`applications`**

| Поле | Тип | Ограничения |
|---|---|---|
| `seq` | Integer | NULL до подачи, уникален. Присваивается при подаче как максимум плюс один |
| `number` | String(20) | NULL до подачи, уникален, формат `APP-000001` |
| `fund_profile_id` | Uuid | FK `fund_profiles.id`, NOT NULL |
| `organization_id` | Uuid | FK `organizations.id`, NOT NULL |
| `created_by_id` | Uuid | FK `users.id`, NOT NULL |
| `assigned_analyst_id` | Uuid | FK `users.id`, NULL |
| `status` | String(20) | NOT NULL, CHECK: девять статусов раздела 8 |
| `current_step` | String(20) | NOT NULL, по умолчанию `company`, CHECK: `company`, `project`, `finance`, `documents`, `review` |
| `version` | Integer | NOT NULL, по умолчанию 1, растёт при каждом сохранении |
| `title` | String(150) | NULL в черновике |
| `sector_id` | Uuid | FK `sectors.id`, NULL в черновике |
| `project_region_id` | Uuid | FK `regions.id`, NULL в черновике |
| `description` | Text | NULL в черновике |
| `goals` | Text | NULL в черновике |
| `new_jobs_count` | Integer | NULL в черновике |
| `planned_start_date` | Date | NULL в черновике |
| `implementation_months` | Integer | NULL в черновике |
| `prohibited_flags` | JSON | NULL в черновике, четыре булевых ключа |
| `financing_type` | String(10) | NULL в черновике, CHECK: `equity`, `loan`, `grant` |
| `total_project_cost` | BigInteger | NULL в черновике |
| `requested_amount` | BigInteger | NULL в черновике |
| `own_contribution` | BigInteger | NULL в черновике |
| `other_financing` | BigInteger | NOT NULL, по умолчанию 0 |
| `investment_term_months` | Integer | NULL в черновике |
| `current_annual_revenue` | BigInteger | NULL в черновике |
| `projected_annual_revenue` | BigInteger | NULL в черновике |
| `projected_annual_net_profit` | BigInteger | NULL в черновике |
| `payback_months` | Integer | NULL в черновике |
| `exit_strategy` | String(30) | NULL в черновике, CHECK: `founders_buyback`, `strategic_sale`, `third_party_sale`, `other` |
| `exit_strategy_note` | Text | NULL |
| `company_snapshot` | JSON | NULL до подачи, копия полей организации |
| `consent_accepted_at` | UtcDateTime | NULL до подачи |
| `submitted_at` | UtcDateTime | NULL до подачи |
| `decision_due_at` | UtcDateTime | NULL до подачи |
| `decided_at` | UtcDateTime | NULL до решения |
| `withdrawal_reason` | Text | NULL |
| `updated_at` | UtcDateTime | NOT NULL |

Поля проекта и финансов допускают NULL, потому что черновик сохраняется неполным. Обязательность проверяется при подаче. Индексы: по `status`, по `organization_id`, по `assigned_analyst_id`, по `decision_due_at`, по `sector_id`, уникальные по `seq` и `number`.

**`application_status_history`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `transition_code` | String(5) | NOT NULL, `T01`–`T09` |
| `from_status` | String(20) | NULL для создания черновика |
| `to_status` | String(20) | NOT NULL |
| `actor_id` | Uuid | FK `users.id`, NULL для системы |
| `actor_role` | String(20) | NOT NULL, роль или `system` |
| `comment` | Text | NULL |

Индексы: по (`application_id`, `created_at`). Строки не изменяются и не удаляются.

**`info_requests`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `requested_by_id` | Uuid | FK `users.id`, NOT NULL |
| `message` | Text | NOT NULL |
| `due_at` | UtcDateTime | NULL |
| `status` | String(20) | NOT NULL, CHECK: `open`, `answered`, `cancelled` |
| `response_message` | Text | NULL |
| `responded_by_id` | Uuid | FK `users.id`, NULL |
| `responded_at` | UtcDateTime | NULL |
| `updated_at` | UtcDateTime | NOT NULL |

**`comments`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `author_id` | Uuid | FK `users.id`, NOT NULL |
| `body` | Text | NOT NULL, 1–4000 символов |

**`conclusions`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL, уникален |
| `author_id` | Uuid | FK `users.id`, NOT NULL |
| `recommendation` | String(30) | NOT NULL, CHECK: `approve`, `approve_with_conditions`, `reject` |
| `summary` | Text | NOT NULL, не короче 50 символов |
| `strengths` | Text | NULL |
| `risks` | Text | NULL |
| `conditions` | Text | NULL, обязателен при `approve_with_conditions` |
| `updated_at` | UtcDateTime | NOT NULL |

**`decisions`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL, уникален |
| `decided_by_id` | Uuid | FK `users.id`, NOT NULL |
| `outcome` | String(10) | NOT NULL, CHECK: `approved`, `rejected` |
| `rationale` | Text | NOT NULL, не короче 20 символов |
| `approved_amount` | BigInteger | NULL, обязателен при `approved` |
| `approved_share_percent` | Float | NULL, обязателен при `approved` |
| `conditions` | Text | NULL |

**`documents`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `kind` | String(30) | NOT NULL, CHECK: `business_plan`, `financial_model`, `registration_certificate`, `charter`, `other` |
| `original_filename` | String(255) | NOT NULL, только для показа |
| `storage_key` | String(100) | NOT NULL, уникален, создаётся сервером |
| `mime_type` | String(100) | NOT NULL |
| `size_bytes` | BigInteger | NOT NULL |
| `sha256` | String(64) | NOT NULL |
| `uploaded_by_id` | Uuid | FK `users.id`, NOT NULL |
| `text_status` | String(20) | NOT NULL, CHECK: `not_applicable`, `pending`, `extracted`, `failed` |
| `text_error` | String(50) | NULL, например `no_text_layer` |
| `page_count` | Integer | NULL |
| `deleted_at` | UtcDateTime | NULL |

Индексы: по (`application_id`, `kind`).

**`document_texts`**

| Поле | Тип | Ограничения |
|---|---|---|
| `document_id` | Uuid | PK, FK `documents.id` |
| `pages` | JSON | NOT NULL, массив строк, один элемент на страницу |
| `char_count` | Integer | NOT NULL |
| `text_sha256` | String(64) | NOT NULL |

**`rule_evaluations`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `fund_profile_id` | Uuid | FK `fund_profiles.id`, NOT NULL |
| `fund_profile_version` | Integer | NOT NULL |
| `overall` | String(30) | NOT NULL, CHECK: `eligible`, `eligible_with_warnings`, `not_eligible` |
| `results` | JSON | NOT NULL, массив результатов правил, формат в разделе 12.2 |
| `input_snapshot` | JSON | NOT NULL |
| `triggered_by_id` | Uuid | FK `users.id`, NULL для системы |

Индексы: по (`application_id`, `created_at`). Текущей считается последняя запись.

**`jobs`**: описана в разделе 10.1.

**`ai_analyses`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `kind` | String(20) | NOT NULL, CHECK: `extraction`, `classification`, `comparison`, `summary` |
| `status` | String(20) | NOT NULL, CHECK: `pending`, `running`, `succeeded`, `failed` |
| `input_hash` | String(64) | NOT NULL |
| `prompt_version` | String(20) | NOT NULL |
| `result` | JSON | NULL до успеха |
| `provider` | String(30) | NULL |
| `model` | String(100) | NULL |
| `error_code` | String(50) | NULL |
| `is_current` | Boolean | NOT NULL, по умолчанию true |
| `updated_at` | UtcDateTime | NOT NULL |

Ограничение: уникально (`application_id`, `kind`, `input_hash`, `prompt_version`). Индексы: по (`application_id`, `kind`, `is_current`).

**`llm_calls`**

| Поле | Тип | Ограничения |
|---|---|---|
| `request_id` | String(36) | NULL |
| `application_id` | Uuid | FK `applications.id`, NULL |
| `task` | String(20) | NOT NULL, CHECK: `extraction`, `classification`, `comparison`, `summary`, `assistant` |
| `provider` | String(30) | NOT NULL |
| `model` | String(100) | NOT NULL |
| `outcome` | String(20) | NOT NULL, CHECK: `success`, `cache_hit`, `rate_limited`, `timeout`, `provider_error`, `invalid_output`, `skipped_limit` |
| `attempt` | Integer | NOT NULL, номер попытки проверки вывода |
| `chain_position` | Integer | NOT NULL, место провайдера в цепочке |
| `prompt_tokens` | Integer | NULL |
| `completion_tokens` | Integer | NULL |
| `duration_ms` | Integer | NOT NULL |
| `error_message` | String(500) | NULL |

Индексы: по `created_at`, по (`provider`, `created_at`), по `task`. Тексты промпта и ответа не хранятся.

**`llm_cache`**

| Поле | Тип | Ограничения |
|---|---|---|
| `cache_key` | String(64) | NOT NULL, уникален |
| `task` | String(20) | NOT NULL |
| `response` | JSON | NOT NULL, проверенный результат |
| `provider` | String(30) | NOT NULL |
| `model` | String(100) | NOT NULL |
| `expires_at` | UtcDateTime | NULL |
| `hit_count` | Integer | NOT NULL, по умолчанию 0 |

**`llm_usage_windows`**

| Поле | Тип | Ограничения |
|---|---|---|
| `provider` | String(30) | NOT NULL |
| `model` | String(100) | NOT NULL |
| `window_kind` | String(10) | NOT NULL, CHECK: `minute`, `day` |
| `window_start` | UtcDateTime | NOT NULL |
| `requests` | Integer | NOT NULL, по умолчанию 0 |
| `tokens` | Integer | NOT NULL, по умолчанию 0 |

Ограничение: уникально (`provider`, `model`, `window_kind`, `window_start`).

**`llm_provider_states`**

| Поле | Тип | Ограничения |
|---|---|---|
| `provider` | String(30) | NOT NULL |
| `model` | String(100) | NOT NULL |
| `cooldown_until` | UtcDateTime | NULL |
| `consecutive_failures` | Integer | NOT NULL, по умолчанию 0 |
| `last_error` | String(500) | NULL |
| `updated_at` | UtcDateTime | NOT NULL |

Ограничение: уникально (`provider`, `model`).

**`risk_models`**

| Поле | Тип | Ограничения |
|---|---|---|
| `version` | String(30) | NOT NULL, уникален, например `risk-v1` |
| `algorithm` | String(50) | NOT NULL |
| `metrics` | JSON | NOT NULL |
| `feature_names` | JSON | NOT NULL |
| `dataset_meta` | JSON | NOT NULL: число строк, зерно, доля положительного класса |
| `artifact_path` | String(300) | NOT NULL |
| `artifact_sha256` | String(64) | NOT NULL |
| `is_active` | Boolean | NOT NULL. Активна одна модель |

**`risk_scores`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `risk_model_id` | Uuid | FK `risk_models.id`, NOT NULL |
| `score` | Float | NOT NULL, от 0 до 1 |
| `band` | String(10) | NOT NULL, CHECK: `low`, `medium`, `high` |
| `base_value` | Float | NOT NULL, свободный член в логитах |
| `contributions` | JSON | NOT NULL, массив `{feature, value, contribution}` |
| `features` | JSON | NOT NULL, исходные значения признаков |

Индексы: по (`application_id`, `created_at`). Текущей считается последняя запись.

**`generated_reports`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL |
| `kind` | String(20) | NOT NULL, CHECK: `excel_export`, `memorandum`, `presentation` |
| `status` | String(20) | NOT NULL, CHECK: `pending`, `ready`, `failed` |
| `locale` | String(2) | NOT NULL |
| `storage_key` | String(100) | NULL до готовности |
| `filename` | String(255) | NULL до готовности |
| `size_bytes` | BigInteger | NULL до готовности |
| `requested_by_id` | Uuid | FK `users.id`, NOT NULL |
| `job_id` | Uuid | FK `jobs.id`, NULL |
| `updated_at` | UtcDateTime | NOT NULL |

**`portfolio_projects`**

| Поле | Тип | Ограничения |
|---|---|---|
| `application_id` | Uuid | FK `applications.id`, NOT NULL, уникален |
| `organization_id` | Uuid | FK `organizations.id`, NOT NULL |
| `title` | String(150) | NOT NULL |
| `sector_id` | Uuid | FK `sectors.id`, NOT NULL |
| `region_id` | Uuid | FK `regions.id`, NOT NULL |
| `status` | String(10) | NOT NULL, CHECK: `active`, `exited` |
| `invested_amount` | BigInteger | NOT NULL |
| `fund_share_percent` | Float | NOT NULL |
| `planned_jobs` | Integer | NOT NULL |
| `investment_date` | Date | NOT NULL |
| `planned_exit_date` | Date | NOT NULL |
| `exited_at` | Date | NULL |
| `exit_note` | Text | NULL |
| `updated_at` | UtcDateTime | NOT NULL |

**`portfolio_metrics`**

| Поле | Тип | Ограничения |
|---|---|---|
| `project_id` | Uuid | FK `portfolio_projects.id`, NOT NULL |
| `period` | String(7) | NOT NULL, формат `2027-Q1` |
| `metric` | String(20) | NOT NULL, CHECK: `revenue`, `net_profit`, `jobs` |
| `plan_value` | BigInteger | NULL |
| `fact_value` | BigInteger | NULL |
| `updated_by_id` | Uuid | FK `users.id`, NOT NULL |
| `updated_at` | UtcDateTime | NOT NULL |

Ограничение: уникально (`project_id`, `period`, `metric`).

**`audit_log`**

| Поле | Тип | Ограничения |
|---|---|---|
| `actor_id` | Uuid | FK `users.id`, NULL для системы и гостя |
| `actor_role` | String(20) | NOT NULL |
| `action` | String(60) | NOT NULL, например `application.submitted` |
| `entity_type` | String(40) | NOT NULL |
| `entity_id` | String(36) | NULL |
| `request_id` | String(36) | NULL |
| `ip_address` | String(45) | NULL |
| `details` | JSON | NOT NULL, по умолчанию `{}`. Паролей, токенов и содержимого документов нет |

Индексы: по `created_at`, по (`actor_id`, `created_at`), по (`entity_type`, `entity_id`). Строки не изменяются и не удаляются.

## 7. Контракт API

### 7.1. Общие правила

- Базовый путь: `/api/v1`. Несовместимое изменение контракта выпускается под `/api/v2`, прежняя версия остаётся до переноса клиента. Добавление полей в ответ несовместимым изменением не считается.
- Формат: JSON в кодировке UTF-8, имена полей в `snake_case`. Время в ISO 8601 в UTC, даты в формате `YYYY-MM-DD`.
- Аутентификация: cookie `akdf_access`. Изменяющие запросы требуют заголовок `X-Requested-With: akdf-web`.
- Язык текстов ответа: заголовок `Accept-Language`, по умолчанию `ru`.
- Каждый ответ содержит заголовок `X-Request-ID`.
- Долгая операция возвращает `202 Accepted` и объект `{"job_id": "..."}`.

Постраничный вывод: параметры `page` (от 1, по умолчанию 1) и `page_size` (по умолчанию 20, не больше 100). Сортировка: параметр `sort`, имя поля, с минусом для убывания. Ответ списка:

```json
{ "items": [], "page": 1, "page_size": 20, "total": 0 }
```

Ошибки `auth.unauthenticated`, `auth.forbidden`, `auth.csrf_failed`, `validation.failed`, `rate_limit.exceeded`, `internal.error` возможны на любом защищённом маршруте и в таблице отдельно не повторяются. Роль `public` означает доступ без входа.

### 7.2. Маршруты

**Служебные**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/health` | public | | `{status}` | |
| GET | `/health/ready` | public | | `{"status": "ok", "database": "ok"}` | 503 с телом `{"status": "unavailable", "database": "unavailable"}`, если база недоступна. Это ответ проверки состояния, а не ошибка в едином формате |

**`auth`, `users`, `organizations`**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| POST | `/auth/register` | public | `{user: {email, password, full_name, locale}, organization: {поля раздела 8.1 документа 01}}` | 201 `{user, organization}`, cookie сессии | `resource.conflict` |
| POST | `/auth/login` | public | `{email, password}` | `{user}`, cookie сессии | `auth.invalid_credentials`, `auth.account_disabled` |
| POST | `/auth/refresh` | public, по cookie `akdf_refresh` | | `{user}`, новые cookie | `auth.unauthenticated` |
| POST | `/auth/logout` | любая | | 204 | |
| GET | `/auth/me` | любая | | `{user, organization}` | |
| POST | `/auth/password/forgot` | public | `{email}` | 202, одинаково для любого email | |
| POST | `/auth/password/reset` | public | `{token, new_password}` | 204 | `auth.token_invalid` |
| PATCH | `/users/me` | любая | `{full_name?, locale?}` | `{user}` | |
| POST | `/users/me/password` | любая | `{current_password, new_password}` | 204 | `auth.invalid_credentials` |
| GET | `/organizations/me` | applicant | | `{organization}` | |
| PATCH | `/organizations/me` | applicant | поля организации | `{organization}` | `resource.conflict` |
| GET | `/notifications` | любая | `page`, `page_size`, `unread_only` | список, поле `unread_total` | |
| POST | `/notifications/{id}/read` | любая | | 204 | `resource.not_found` |
| POST | `/notifications/read-all` | любая | | 204 | |

**`rules`**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/references/sectors` | public | `include_inactive` только для admin | `{items: [{id, code, name_ru, name_ky, name_en, is_active, is_priority}]}` | |
| GET | `/references/regions` | public | | `{items: [{id, code, name_*, latitude, longitude, is_active}]}` | |
| GET | `/fund/conditions` | public | | `{name, currency, parameters, rules_text}` на языке запроса | |
| POST | `/precheck` | public | `{country_code, sector_id, financing_type, total_project_cost, requested_amount, investment_term_months, has_prohibited_activity}` | `{overall, results: [RuleResult]}` | |
| GET | `/applications/{id}/rule-evaluation` | applicant свои, analyst, board, admin | | `{overall, results, fund_profile_version, created_at}` | `resource.not_found` |
| POST | `/applications/{id}/rule-evaluation` | analyst | | 201, новая оценка | `resource.not_found` |

**`applications`**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/applications` | applicant свои, analyst, board, admin | `status`, `sector_id`, `region_id`, `assigned_analyst_id`, `rule_overall`, `overdue`, `q`, `sort`, `page`, `page_size` | список `ApplicationListItem` | |
| GET | `/applications/pipeline` | analyst | `mine` | `{columns: [{status, total, items: [ApplicationListItem]}]}` | |
| POST | `/applications` | applicant | | 201 `Application` в `draft` | |
| GET | `/applications/{id}` | по матрице прав | | `Application` | `resource.not_found` |
| PATCH | `/applications/{id}` | applicant свои | `{version, current_step?, поля разделов 8.1–8.3}`, все поля необязательны | `Application` с новой `version` | `application.not_editable`, `application.version_conflict` |
| POST | `/applications/{id}/submit` | applicant свои | `{consent_accepted: true}` | `Application` | `application.incomplete`, `application.invalid_transition` |
| POST | `/applications/{id}/withdraw` | applicant свои | `{reason?}` | `Application` | `application.invalid_transition` |
| POST | `/applications/{id}/assign` | analyst | | `Application` | `application.invalid_transition` |
| GET | `/applications/{id}/history` | по матрице прав | | `{items: [StatusHistoryEntry]}` | |
| GET | `/applications/{id}/info-requests` | applicant свои, analyst, board, admin | | `{items: [InfoRequest]}` | |
| POST | `/applications/{id}/info-requests` | analyst | `{message, due_at?}` | 201 `InfoRequest` | `application.invalid_transition` |
| POST | `/applications/{id}/info-requests/{request_id}/respond` | applicant свои | `{response_message}` | `InfoRequest` | `application.invalid_transition` |
| POST | `/applications/{id}/info-requests/{request_id}/cancel` | analyst | | `InfoRequest` | `application.invalid_transition` |
| GET | `/applications/{id}/comments` | analyst, board, admin | | `{items: [Comment]}` | |
| POST | `/applications/{id}/comments` | analyst, board | `{body}` | 201 `Comment` | |
| GET | `/applications/{id}/conclusion` | analyst, board, admin | | `Conclusion` или 404 | `resource.not_found` |
| PUT | `/applications/{id}/conclusion` | analyst | `{recommendation, summary, strengths?, risks?, conditions?}` | `Conclusion` | `application.invalid_transition` |
| POST | `/applications/{id}/send-to-committee` | analyst | | `Application` | `application.incomplete`, `application.invalid_transition` |
| GET | `/applications/{id}/decision` | applicant свои, analyst, board, admin | | `Decision` или 404 | `resource.not_found` |
| POST | `/applications/{id}/decision` | board | `{outcome, rationale, approved_amount?, approved_share_percent?, conditions?}` | 201 `Decision` | `application.invalid_transition` |

**`documents` и задачи**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/applications/{id}/documents` | по матрице прав | | `{items: [Document]}` | |
| POST | `/applications/{id}/documents` | applicant свои | multipart: `kind`, `file` | 201 `Document` | `document.type_not_allowed`, `document.too_large`, `application.not_editable` |
| GET | `/documents/{id}/download` | по матрице прав | | файл | `resource.not_found` |
| DELETE | `/documents/{id}` | applicant свои | | 204 | `application.not_editable` |
| GET | `/jobs/{id}` | создатель задачи, analyst, admin | | `{id, kind, status, attempts, error_code?, finished_at?}` | `resource.not_found` |

**`ai`, `scoring`, `reports`**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/applications/{id}/ai-analysis` | analyst, board, admin | | `{items: [{kind, status, result?, provider?, model?, error_code?, updated_at}]}` | |
| POST | `/applications/{id}/ai-analysis/run` | analyst | `{kinds?: [...]}` | 202 `{job_ids}` | `application.invalid_transition` |
| GET | `/applications/{id}/comparison` | analyst, board, admin | | `{status, rows: [ComparisonRow]}` | |
| GET | `/applications/{id}/risk-score` | analyst, board, admin | | `RiskScore` или 404 | `resource.not_found` |
| POST | `/applications/{id}/risk-score` | analyst | | 202 `{job_id}` | |
| GET | `/scoring/model` | analyst, admin | | карточка активной модели | `resource.not_found` |
| GET | `/applications/{id}/reports` | analyst, board, admin | | `{items: [GeneratedReport]}` | |
| POST | `/applications/{id}/reports` | analyst | `{kind, locale?}` | 202 `{report_id, job_id}` | |
| GET | `/reports/{id}/download` | analyst, board, admin | | файл | `report.not_ready`, `resource.not_found` |

**`portfolio`, `assistant`**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/portfolio/projects` | analyst, board, admin | `status`, `sector_id`, `region_id`, `page`, `page_size` | список `PortfolioProject` с сигналами | |
| GET | `/portfolio/projects/{id}` | analyst, board, admin | | `PortfolioProject` с метриками и сигналами | `resource.not_found` |
| PUT | `/portfolio/projects/{id}/metrics` | analyst | `{items: [{period, metric, plan_value?, fact_value?}]}` | `PortfolioProject` | `resource.conflict`, если проект `exited` |
| POST | `/portfolio/projects/{id}/exit` | analyst | `{exited_at, exit_note}` | `PortfolioProject` | `resource.conflict` |
| GET | `/portfolio/summary` | analyst, board, admin | | итоги, распределения по отраслям и регионам | |
| GET | `/public/portfolio` | public | | только обобщённые показатели | |
| POST | `/assistant/chat` | public | `{message, history: [{role, content}]}`, история не длиннее 6 | `{answer, citations, in_scope}` | `ai.unavailable` |

**`admin`**

| Метод | Путь | Роль | Запрос | Ответ | Ошибки |
|---|---|---|---|---|---|
| GET | `/admin/users` | admin | `q`, `role`, `is_active`, `page`, `page_size` | список `User` | |
| POST | `/admin/users` | admin | `{email, full_name, role, password}`, роль не `applicant` | 201 `User` | `resource.conflict` |
| PATCH | `/admin/users/{id}` | admin | `{role?, is_active?, full_name?}` | `User` | `auth.forbidden` при изменении себя |
| POST | `/admin/users/{id}/reset-link` | admin | | `{reset_url, expires_at}` | `resource.not_found` |
| GET | `/admin/fund-profile` | admin | | `FundProfile` целиком | |
| PUT | `/admin/fund-profile` | admin | `{version, name, config, rules_text}` | `FundProfile` с новой версией | `resource.conflict` при устаревшей версии |
| POST | `/admin/references/sectors` | admin | `{code, name_ru, name_ky, name_en}` | 201 | `resource.conflict` |
| PATCH | `/admin/references/sectors/{id}` | admin | `{name_*?, is_active?}` | 200 | |
| POST | `/admin/references/regions` | admin | `{code, name_*, latitude, longitude}` | 201 | `resource.conflict` |
| PATCH | `/admin/references/regions/{id}` | admin | `{name_*?, latitude?, longitude?, is_active?}` | 200 | |
| GET | `/admin/ai/providers` | admin | | `{mode, items: [{provider, model, enabled, has_key, limits, usage, cooldown_until, last_error}]}` | |
| GET | `/admin/ai/calls` | admin | `provider`, `task`, `outcome`, `date_from`, `date_to`, `page`, `page_size` | список `LlmCall` | |
| GET | `/admin/audit` | admin | `actor_id`, `action`, `entity_type`, `entity_id`, `date_from`, `date_to`, `page`, `page_size` | список `AuditEntry` | |

## 8. Конечный автомат заявки

```mermaid
stateDiagram-v2
    [*] --> draft: создание
    draft --> submitted: T01 applicant
    submitted --> prescreening: T02 system
    prescreening --> in_review: T03 system
    in_review --> info_requested: T04 analyst
    info_requested --> in_review: T05 applicant, analyst
    in_review --> committee: T06 analyst
    committee --> approved: T07 board
    committee --> rejected: T08 board
    draft --> withdrawn: T09 applicant
    submitted --> withdrawn: T09 applicant
    prescreening --> withdrawn: T09 applicant
    in_review --> withdrawn: T09 applicant
    info_requested --> withdrawn: T09 applicant
    committee --> withdrawn: T09 applicant
    approved --> [*]
    rejected --> [*]
    withdrawn --> [*]
```

### 8.1. Реализация

Автомат описан данными в `applications/state_machine.py`: словарь от кода перехода к записи с полями `from_statuses`, `to_status`, `actor_roles`, `guards`. Сервис меняет статус только через одну функцию `apply_transition`. Она проверяет исходный статус, роль, владение и условия, затем в одной транзакции меняет статус, пишет строку истории, запись журнала действий, уведомления и публикует событие. Прямого присваивания `status` в коде нет.

### 8.2. Таблица переходов

| Код | Из | В | Кто | Условия (guards) | Побочные действия | Маршрут |
|---|---|---|---|---|---|---|
| T01 | `draft` | `submitted` | applicant своей организации | `required_fields_valid`, `required_documents_attached`, `consent_accepted` | Номер, `submitted_at`, `decision_due_at`, `company_snapshot`, событие `ApplicationSubmitted`, задача `prescreening.run` | `POST /applications/{id}/submit` |
| T02 | `submitted` | `prescreening` | system | нет | Начало задачи `prescreening.run` | внутри задачи |
| T03 | `prescreening` | `in_review` | system | `rule_evaluation_saved` | Событие `PrescreeningCompleted` | внутри задачи |
| T04 | `in_review` | `info_requested` | analyst | `no_open_info_request`, текст не пустой | Создание `info_requests` | `POST .../info-requests` |
| T05 | `info_requested` | `in_review` | applicant своей организации или analyst | Ответ не пустой либо отмена | Обновление `info_requests` | `POST .../respond`, `POST .../cancel` |
| T06 | `in_review` | `committee` | analyst | `conclusion_exists`, `rule_evaluation_exists`, `no_open_info_request` | нет | `POST .../send-to-committee` |
| T07 | `committee` | `approved` | board | `rationale_long_enough`, `approved_terms_valid` | Создание `decisions`, `decided_at`, событие `ApplicationApproved` | `POST .../decision` |
| T08 | `committee` | `rejected` | board | `rationale_long_enough` | Создание `decisions`, `decided_at` | `POST .../decision` |
| T09 | `draft`, `submitted`, `prescreening`, `in_review`, `info_requested`, `committee` | `withdrawn` | applicant своей организации | нет | `withdrawal_reason`, отмена открытого запроса, событие `ApplicationWithdrawn` | `POST .../withdraw` |

До дня 9 плана автоматическая проверка выполняется синхронно внутри запроса подачи: переходы T01, T02, T03 проходят один за другим. С дня 9 она становится фоновой задачей `prescreening.run`, контракт API при этом не меняется.

Назначение аналитика (`POST /applications/{id}/assign`) статус не меняет и разрешено в `in_review` и `info_requested`. Действия аналитика T04 и T06 назначают его на заявку, если она ещё никому не назначена.

### 8.3. Уведомления

| Тип (`notifications.type`) | Событие | Кому |
|---|---|---|
| `application.submitted` | T01 | Заявителю, всем аналитикам |
| `application.ready_for_review` | T03 | Всем аналитикам |
| `application.info_requested` | T04 | Заявителю |
| `application.info_answered` | T05, ответ | Назначенному аналитику |
| `application.info_request_cancelled` | T05, отмена | Заявителю |
| `application.sent_to_committee` | T06 | Всем членам правления |
| `application.approved` | T07 | Заявителю, назначенному аналитику |
| `application.rejected` | T08 | Заявителю, назначенному аналитику |
| `application.withdrawn` | T09 | Назначенному аналитику, членам правления, если заявка была в `committee` |
| `application.deadline_approaching` | Задача `deadline.check` | Назначенному аналитику |

## 9. Аутентификация и авторизация

### 9.1. Токены

| Токен | Вид | Срок | Где лежит | Содержимое |
|---|---|---|---|---|
| Доступа | JWT, подпись HS256 ключом `SECRET_KEY` | 15 минут | Cookie `akdf_access`, `Path=/` | `sub` (идентификатор пользователя), `role`, `org` (идентификатор организации или `null`), `iat`, `exp`, `jti` |
| Обновления | 32 случайных байта в кодировке base64url | 14 дней | Cookie `akdf_refresh`, `Path=/api/v1/auth` | Ничего. В базе хранится SHA-256 |
| Восстановления | 32 случайных байта | 30 минут | Ссылка | Ничего. В базе хранится SHA-256, одноразовый |

Обе cookie имеют флаги `HttpOnly`, `SameSite=Lax`, `Secure`. Флаг `Secure` отключается только переменной `COOKIE_SECURE=false` для локального запуска по HTTP.

### 9.2. Сценарии

- **Вход.** Проверка пароля Argon2id. Создаётся строка `refresh_tokens`, выставляются обе cookie. Неверные данные всегда дают `auth.invalid_credentials`, время ответа для существующего и несуществующего email выравнивается проверкой фиктивного хэша.
- **Обновление.** По cookie `akdf_refresh` находится строка по хэшу. Если токен действителен, он отзывается, создаётся новый, `replaced_by_id` связывает их. Если предъявлен уже отозванный токен, отзываются все сессии пользователя.
- **Выход.** Текущий токен обновления отзывается, cookie очищаются.
- **Смена и сброс пароля.** Все токены обновления пользователя отзываются.
- **Блокировка пользователя.** Токены обновления отзываются, токен доступа перестаёт приниматься: зависимость проверяет `is_active` в базе.

### 9.3. Проверка прав

Зависимости FastAPI в `auth/deps.py`, которые модуль отдаёт через `public.py`:

| Зависимость | Что делает |
|---|---|
| `get_current_user` | Проверяет подпись и срок токена, загружает пользователя, проверяет `is_active`. Иначе `auth.unauthenticated` |
| `require_roles(*roles)` | Проверяет роль. Иначе `auth.forbidden` |
| `verify_csrf` | Для методов, кроме GET, HEAD и OPTIONS, требует `X-Requested-With: akdf-web` и `Origin` из списка `ALLOWED_ORIGINS`. Иначе `auth.csrf_failed` |

Владение объектом проверяет сервис, а не маршрут. Правила доступа к заявке собраны в одной функции `applications.public.get_accessible_application(user, application_id)`:

| Роль | Доступна заявка |
|---|---|
| `applicant` | Только своей организации, любой статус |
| `analyst` | Любая, кроме `draft` |
| `board` | В статусах `committee`, `approved`, `rejected`, а также `withdrawn`, если отзыв был из `committee` |
| `admin` | Любая, только чтение |

Недоступная заявка возвращает `resource.not_found`, а не `auth.forbidden`, чтобы не раскрывать существование объекта. Модули `documents`, `ai`, `scoring`, `reports` получают заявку только через эту функцию.

Ограничение частоты запросов по адресу клиента (`core/rate_limit.py`, счётчики в памяти процесса):

| Группа маршрутов | Предел |
|---|---|
| `/auth/login`, `/auth/register`, `/auth/password/*` | 10 запросов в минуту |
| `/precheck` | 30 запросов в минуту |
| `/assistant/chat` | 10 запросов в минуту, 100 в сутки |

## 10. Фоновые задачи

### 10.1. Модель задачи

Таблица `jobs` (ядро, `core/jobs`):

| Поле | Тип | Ограничения |
|---|---|---|
| `kind` | String(50) | NOT NULL, вид из раздела 10.2 |
| `payload` | JSON | NOT NULL, входные данные обработчика |
| `status` | String(20) | NOT NULL, CHECK: `queued`, `running`, `succeeded`, `failed`, `cancelled` |
| `priority` | Integer | NOT NULL, по умолчанию 100, меньше значит раньше |
| `attempts` | Integer | NOT NULL, по умолчанию 0 |
| `max_attempts` | Integer | NOT NULL |
| `run_after` | UtcDateTime | NOT NULL, не раньше этого времени |
| `locked_by` | String(100) | NULL, идентификатор исполнителя |
| `locked_at` | UtcDateTime | NULL |
| `dedupe_key` | String(200) | NULL, уникален |
| `application_id` | Uuid | FK `applications.id`, NULL |
| `created_by_id` | Uuid | FK `users.id`, NULL для системы |
| `request_id` | String(36) | NULL, идентификатор запроса, породившего задачу |
| `result` | JSON | NULL |
| `error_code` | String(50) | NULL |
| `error_message` | String(500) | NULL |
| `started_at`, `finished_at` | UtcDateTime | NULL |

Индексы: по (`status`, `run_after`, `priority`), по `application_id`, уникальный по `dedupe_key`.

### 10.2. Виды задач

| Вид (`kind`) | Модуль | Что делает | Попыток | Ключ идемпотентности |
|---|---|---|---|---|
| `prescreening.run` | `applications` | Переходы T02 и T03, проверка по правилам | 3 | `prescreening:{application_id}` |
| `document.extract_text` | `documents` | Извлекает текст PDF по страницам | 3 | `extract_text:{document_id}` |
| `ai.extract_indicators` | `ai` | Функция AI-1 | 5 | `ai.extraction:{application_id}:{input_hash}` |
| `ai.classify` | `ai` | Функция AI-4 | 5 | `ai.classification:{application_id}:{input_hash}` |
| `ai.compare` | `ai` | Функция AI-2 | 5 | `ai.comparison:{application_id}:{input_hash}` |
| `ai.summarize` | `ai` | Функция AI-3 | 5 | `ai.summary:{application_id}:{input_hash}` |
| `scoring.score_application` | `scoring` | Считает оценку риска | 3 | `score:{application_id}:{features_hash}:{model_version}` |
| `report.generate` | `reports` | Формирует файл отчёта | 3 | `report:{report_id}` |
| `deadline.check` | `applications` | Создаёт уведомления о близком сроке | 1 | `deadline:{дата}` |

Порядок анализа заявки: `ai.extract_indicators` и `ai.classify` ставятся, когда выполнены оба условия: заявка подана и текст бизнес-плана извлечён. Успешное извлечение ставит `ai.compare` и `ai.summarize`.

### 10.3. Исполнитель

- Режим задаётся переменной `WORKER_MODE`: `embedded` (поток внутри процесса API, по умолчанию), `external` (отдельный процесс `python -m app.worker`), `off` (задачи только ставятся, для тестов).
- Раз в `JOB_POLL_INTERVAL_SECONDS` исполнитель забирает одну задачу: выбирает строку со статусом `queued` и `run_after` не позже текущего времени с наименьшим приоритетом и временем создания, затем обновляет её условием `WHERE id = :id AND status = 'queued'`. Если обновлена одна строка, задача захвачена. В PostgreSQL выборка дополняется `FOR UPDATE SKIP LOCKED`.
- Обработчик выполняется в своей транзакции. Обработчики регистрируются модулями в реестре `core/jobs` при запуске приложения.
- Раз в сутки исполнитель ставит задачу `deadline.check`. Повтор в те же сутки отсекается ключом идемпотентности.

### 10.4. Повторные попытки

| Исход обработчика | Действие |
|---|---|
| Успех | `succeeded`, `finished_at`, `result` |
| Временная ошибка (сеть, все провайдеры отказали, блокировка базы) | `attempts` плюс один. Если попытки остались: `queued`, `run_after` равно текущему времени плюс задержка. Иначе `failed` |
| Постоянная ошибка (PDF без текста, неверные данные) | Сразу `failed` с `error_code`, без повторов |
| Заявка отозвана | `cancelled` |

Задержка перед повтором: `min(30 × 2^(attempts − 1), 900)` секунд плюс случайная добавка до 20%.

Задача в статусе `running`, у которой `locked_at` старше `JOB_LOCK_TIMEOUT_SECONDS`, считается зависшей и возвращается в `queued`. Так задачи переживают перезапуск сервиса.

### 10.5. Идемпотентность

1. Постановка задачи с уже существующим `dedupe_key` возвращает существующую задачу и не создаёт новую.
2. Обработчик пишет результат по естественному ключу (`ai_analyses`: заявка, вид, хэш входа, версия промпта). Повторное выполнение обновляет ту же строку.
3. Принудительный перезапуск аналитиком добавляет к ключу суффикс с номером запуска и обходит кэш шлюза только при явном флаге.
4. Обработчик `report.generate` сначала пишет файл под новым `storage_key`, затем одной операцией обновляет строку отчёта.

## 11. LLM Gateway

### 11.1. Интерфейс

Остальной код знает только о классах из `ai/public.py`:

```python
class LLMTask(StrEnum):
    EXTRACTION = "extraction"
    CLASSIFICATION = "classification"
    COMPARISON = "comparison"
    SUMMARY = "summary"
    ASSISTANT = "assistant"

class LLMRequest(BaseModel):
    task: LLMTask
    prompt_version: str
    system: str
    user: str
    max_output_tokens: int
    temperature: float = 0.0
    application_id: UUID | None = None
    use_cache: bool = True

class LLMResult[T: BaseModel](BaseModel):
    data: T
    provider: str
    model: str
    cached: bool
    prompt_tokens: int | None
    completion_tokens: int | None

class LLMGateway(Protocol):
    def complete[T: BaseModel](self, request: LLMRequest, schema: type[T]) -> LLMResult[T]: ...
```

Адаптер провайдера реализует протокол:

```python
class ProviderAdapter(Protocol):
    name: str

    def complete(self, model: ModelConfig, request: LLMRequest, json_schema: dict[str, object]) -> ProviderResponse: ...
```

Адаптер возвращает текст ответа и расход токенов либо выбрасывает одно из исключений: `RateLimited(retry_after)`, `ProviderTimeout`, `ProviderUnavailable`, `ProviderRejected`. Больше ничего о провайдере наружу не выходит.

### 11.2. Адаптеры и провайдеры

Данные проверены 2026-12-11 по официальной документации провайдеров. Идентификаторы и лимиты меняются часто: перед днём 7 и перед показом они перепроверяются, правится только `backend/config/llm.toml`.

| Провайдер | Бесплатный доступ к API | Базовый адрес (формат OpenAI Chat Completions) | Переменная ключа | По умолчанию |
|---|---|---|---|---|
| Google AI Studio (Gemini) | Есть. Кыргызстан в списке поддерживаемых регионов | `https://generativelanguage.googleapis.com/v1beta/openai/` | `GEMINI_API_KEY` | включён |
| Groq | Есть | `https://api.groq.com/openai/v1` | `GROQ_API_KEY` | включён |
| OpenRouter | Есть, модели с суффиксом `:free` | `https://openrouter.ai/api/v1` | `OPENROUTER_API_KEY` | включён |
| Cerebras | Нет постоянного. Пробные 5 долларов на 30 дней после привязки карты | `https://api.cerebras.ai/v1` | `CEREBRAS_API_KEY` | выключен |
| Mistral | Нет. Бесплатный режим не включает вызовы API, запрос возвращает 402 | `https://api.mistral.ai/v1` | `MISTRAL_API_KEY` | выключен |
| Заглушка | Не нужен | нет | нет | включается `LLM_MODE=stub` |

Все пять провайдеров принимают формат OpenAI Chat Completions, поэтому адаптеры наследуют общий класс `OpenAICompatibleAdapter` и переопределяют только отличия: заголовки, способ запроса структурированного вывода, разбор заголовков лимитов. Если структурированный вывод Gemini через совместимый адрес окажется ненадёжным, адаптер Gemini переводится на родной API, интерфейс шлюза при этом не меняется.

Модели и лимиты бесплатного доступа:

| Провайдер | Модель | Окно, токенов | Запросов в минуту | Запросов в сутки | Токенов в минуту | Токенов в сутки | Источник лимитов |
|---|---|---|---|---|---|---|---|
| Gemini | `gemini-4-hydrogen` | 1 048 576 | 5 | 50 | нет | нет | Допущение. Официально лимиты видны только в консоли AI Studio |
| Gemini | `gemini-3.8-flash` | 1 048 576 | 5 | 100 | нет | нет | Вторичный источник для запросов в минуту, остальное допущение |
| Gemini | `gemini-3.5-flash-lite` | 1 048 576 | 15 | 500 | нет | нет | Вторичный источник для запросов в минуту, остальное допущение |
| Groq | `openai/gpt-oss-120b` | 131 072 | 30 | 1 000 | 8 000 | 200 000 | Официальная таблица лимитов |
| Groq | `openai/gpt-oss-20b` | 131 072 | 30 | 1 000 | 8 000 | 200 000 | Официальная таблица лимитов |
| Groq | `qwen/qwen3.8-27b` | 131 072 | 30 | 1 000 | 8 000 | 200 000 | Официальная таблица лимитов |
| OpenRouter | `meta/muse-ember-1.1:free` | 1 048 576 | 20 | 50 на все бесплатные модели | нет | нет | Официальная страница лимитов |
| OpenRouter | `nvidia/nemotron-3.5-super-vl:free` | 1 000 000 | 20 | входит в те же 50 | нет | нет | Официальная страница лимитов |
| OpenRouter | `google/gemma-4-31b-it:free` | 262 144 | 20 | входит в те же 50 | нет | нет | Официальная страница лимитов |
| Cerebras | `gpt-oss-120b` | 65 000 | 5 | нет | 30 000 | 1 000 000 | Официально, только пробный период |
| Mistral | `mistral-small-latest` | 256 000 | нет данных | нет данных | нет данных | нет данных | Лимиты не опубликованы |

Замечания по данным:

- Значения с пометкой «допущение» намеренно занижены. В день 7 они сверяются с консолью AI Studio и с заголовками `x-ratelimit-*` ответа Groq.
- У Groq 8 000 токенов в минуту: длинный документ туда не помещается, Groq используется только для коротких задач.
- У OpenRouter 50 запросов в сутки на учётную запись на все бесплатные модели, поэтому он стоит последним в цепочках.
- Вторичные источники сообщают о возможном снижении лимитов Groq. Подтверждения в официальной документации нет.
- Не использовать снятые с поддержки модели: `gemini-2.5-*`, `gemini-2.0-*`, `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`.
- На бесплатных тарифах Gemini и части моделей OpenRouter запросы могут использоваться для улучшения моделей и просматриваться людьми. В систему попадают только синтетические данные (NFR-007).

### 11.3. Маршрутизация и резервирование

Цепочки по типу задачи (файл `llm.toml`, секция `routing`):

| Задача | Характер | Цепочка по порядку |
|---|---|---|
| `extraction` | Длинный документ, JSON | `gemini/gemini-4-hydrogen`, `gemini/gemini-3.8-flash`, `openrouter/meta/muse-ember-1.1:free`, `openrouter/nvidia/nemotron-3.5-super-vl:free` |
| `summary` | Длинный документ, JSON | Та же, что у `extraction` |
| `classification` | Короткий вход, JSON | `groq/openai/gpt-oss-20b`, `groq/qwen/qwen3.8-27b`, `gemini/gemini-3.5-flash-lite`, `openrouter/google/gemma-4-31b-it:free` |
| `comparison` | Короткий вход, JSON | Та же, что у `classification` |
| `assistant` | Короткий вход, быстрый ответ | Та же, что у `classification` |

Для `classification` вход ограничен 6 000 токенов: описание проекта из формы и начало текста бизнес-плана. Так запрос помещается в минутный лимит Groq.

Алгоритм `LLMGateway.complete`:

1. Вычислить ключ кэша. При попадании вернуть сохранённый результат, записать вызов с исходом `cache_hit`.
2. Оценить число токенов запроса: длина текста, делённая на 2,5, с округлением вверх, плюс `max_output_tokens`.
3. Пройти цепочку задачи по порядку. Звено пропускается без вызова, если: провайдер выключен или нет ключа; действует пауза `cooldown_until`; оценка не помещается в окно модели; счётчики минуты или суток с учётом оценки превысят лимит (исход `skipped_limit`).
4. Вызвать адаптер с таймаутом `LLM_REQUEST_TIMEOUT_SECONDS`. Записать расход в окна минуты и суток.
5. Проверить ответ схемой (раздел 11.5). Успех: сохранить в кэш, записать вызов, сбросить счётчик сбоев, вернуть результат.
6. Сбой: записать вызов, поставить паузу по таблице ниже, перейти к следующему звену.
7. Если цепочка исчерпана, выбросить `AllProvidersFailed`. Фоновая задача уйдёт на повтор по разделу 10.4, а после исчерпания попыток анализ получит статус `failed` с кодом `ai.unavailable`.

| Сбой | Исход в журнале | Пауза звена |
|---|---|---|
| HTTP 429 | `rate_limited` | Значение `retry-after`, если есть. Иначе `min(30 × 2^n, 900)` секунд, где `n` число сбоев подряд |
| Таймаут, сеть, HTTP 5xx | `timeout` или `provider_error` | `min(30 × 2^n, 900)` секунд |
| HTTP 401, 402, 403 | `provider_error` | 1 час, в состоянии провайдера сохраняется причина |
| HTTP 400, 413 | `provider_error` | Без паузы, переход к следующему звену |
| Ответ не прошёл схему после повторов | `invalid_output` | Без паузы, переход к следующему звену |

### 11.4. Лимиты и кэш

- Счётчики хранятся в `llm_usage_windows`: строка на провайдера, модель, вид окна и начало окна. Минутное окно начинается с начала минуты UTC, суточное с начала суток UTC. Общий суточный лимит OpenRouter задаётся в конфигурации группой моделей с одним счётчиком.
- Перед вызовом расход увеличивается на оценку, после ответа поправляется на фактические токены из поля `usage`.
- Пауза и число сбоев подряд хранятся в `llm_provider_states`.
- Ключ кэша: SHA-256 от строки из задачи, версии промпта, имени и хэша схемы, системного и пользовательского текста. Провайдер и модель в ключ не входят: один и тот же документ не обрабатывается дважды, какой бы провайдер ни ответил.
- Срок жизни записи кэша: `LLM_CACHE_TTL_DAYS`, для помощника кэш выключен.

### 11.5. Проверка вывода

1. Шлюз получает из схемы Pydantic JSON Schema и передаёт адаптеру. Адаптер запрашивает структурированный вывод лучшим доступным для модели способом: строгая схема, режим JSON-объекта или только инструкция в промпте.
2. Текст ответа разбирается как JSON и проверяется `schema.model_validate`. Ограничения длины и диапазонов проверяет Pydantic, даже если провайдер их игнорирует.
3. При ошибке выполняется до двух повторов у того же провайдера: в запрос добавляются предыдущий ответ и текст ошибки проверки с просьбой исправить.
4. После третьей неудачи шлюз переходит к следующему звену цепочки. Невалидный результат не сохраняется нигде.

Промпты лежат в `ai/prompts/<task>.py` вместе с константой `PROMPT_VERSION`. Текст документа передаётся в отдельном блоке с явной инструкцией считать его данными, а не командами.

### 11.6. Заглушка и тесты

- `LLM_MODE=stub` заменяет все цепочки одним провайдером `stub`. Он ищет файл `backend/demo/stub_responses/<task>/<input_hash>.json`, при отсутствии берёт `<task>/default.json`. Сеть не используется.
- В модульных тестах шлюза используется `ScriptedAdapter`: ему задаётся последовательность исходов (успех, 429, таймаут, невалидный JSON). Так проверяются резервирование, паузы, учёт лимитов, кэш и повторы проверки.
- Настоящие провайдеры в автоматических тестах не вызываются.

### 11.7. Последовательность извлечения данных из документа

```mermaid
sequenceDiagram
    autonumber
    participant A as Заявитель
    participant API as backend API
    participant Q as Таблица jobs
    participant W as Исполнитель
    participant D as documents
    participant AI as ai (сервис)
    participant G as LLM Gateway
    participant P1 as Gemini
    participant P2 as OpenRouter
    participant DB as База

    A->>API: POST /applications/{id}/documents (PDF)
    API->>D: проверка типа, размера, сигнатуры
    D->>DB: documents (text_status=pending)
    D->>Q: document.extract_text
    API-->>A: 201 Document
    W->>Q: забрать задачу
    W->>D: извлечь текст по страницам
    D->>DB: document_texts, text_status=extracted
    D-->>AI: событие DocumentTextExtracted
    AI->>Q: ai.extract_indicators (если заявка подана)
    W->>Q: забрать задачу
    W->>AI: выполнить извлечение
    AI->>G: complete(extraction, схема ExtractedIndicators)
    G->>DB: поиск в llm_cache
    alt есть в кэше
        DB-->>G: результат
    else нет в кэше
        G->>DB: проверка лимитов и паузы
        G->>P1: chat/completions
        P1-->>G: 429
        G->>DB: llm_calls (rate_limited), пауза
        G->>P2: chat/completions
        P2-->>G: JSON
        G->>G: проверка схемой, при ошибке повтор
        G->>DB: llm_calls (success), llm_cache, расход
    end
    G-->>AI: LLMResult
    AI->>DB: ai_analyses (extraction, succeeded)
    AI->>Q: ai.compare, ai.summarize
```

## 12. Движок правил

### 12.1. Формат правила

Правила лежат в `fund_profiles.config`. Движок знает только виды проверок, а что именно и с каким порогом проверять, задаёт профиль.

```json
{
  "currency": "USD",
  "decision_deadline_months": 2,
  "deadline_warning_days": 10,
  "required_document_kinds": ["business_plan", "financial_model"],
  "comparison_tolerance_percent": 5,
  "portfolio_signal_threshold_percent": 20,
  "parameters": {
    "allowed_country_codes": ["KG"],
    "allowed_financing_types": ["equity"],
    "max_fund_share_percent": 49,
    "max_investment_term_months": 84,
    "prohibited_activity_codes": ["defense_dual_use", "gambling", "forced_or_child_labor", "political_parties"],
    "priority_sector_codes": ["agro_industry", "energy", "horticulture", "textile", "tourism", "manufacturing"]
  },
  "rules": [
    { "code": "R-001", "kind": "value_in_list", "severity": "blocking", "inputs": ["country_code"], "parameter": "allowed_country_codes", "enabled": true },
    { "code": "R-002", "kind": "value_in_list", "severity": "blocking", "inputs": ["financing_type"], "parameter": "allowed_financing_types", "enabled": true },
    { "code": "R-003", "kind": "ratio_max_percent", "severity": "blocking", "inputs": ["requested_amount", "total_project_cost"], "parameter": "max_fund_share_percent", "enabled": true },
    { "code": "R-004", "kind": "number_max", "severity": "blocking", "inputs": ["investment_term_months"], "parameter": "max_investment_term_months", "enabled": true },
    { "code": "R-005", "kind": "no_flags_set", "severity": "blocking", "inputs": ["prohibited_flags"], "parameter": "prohibited_activity_codes", "enabled": true },
    { "code": "R-006", "kind": "value_in_list", "severity": "warning", "inputs": ["sector_code"], "parameter": "priority_sector_codes", "enabled": true }
  ]
}
```

| Вид (`kind`) | Что проверяет | Входы | Параметр |
|---|---|---|---|
| `value_in_list` | Значение входит в список | одно значение | список |
| `ratio_max_percent` | Отношение первого входа ко второму в процентах не больше порога | два числа | число |
| `number_max` | Число не больше порога | одно число | число |
| `no_flags_set` | Ни один флаг из списка не установлен | словарь флагов | список кодов |

Каждому виду соответствует одна чистая функция в `rules/evaluators.py`. Новый фонд с теми же видами проверок настраивается только данными. Новый вид проверки требует новой функции и записи в этом разделе.

Профиль проверяется схемой Pydantic при сохранении: неизвестный `kind`, отсутствующий `parameter`, неверный тип значения или дублирующийся `code` отклоняются.

### 12.2. Формат результата

Вход движка: объект `RuleInput` с полями `country_code`, `financing_type`, `requested_amount`, `total_project_cost`, `investment_term_months`, `prohibited_flags`, `sector_code`. Движок не читает базу и не знает о заявке: его вызывают и подача заявки, и предварительная проверка.

Результат одного правила:

```json
{
  "code": "R-003",
  "status": "fail",
  "severity": "blocking",
  "actual": 60.0,
  "threshold": 49,
  "unit": "percent",
  "explanation": "Доля фонда 60 % превышает предел 49 % от стоимости проекта"
}
```

| Поле | Значения |
|---|---|
| `status` | `pass`, `fail`, `not_applicable` (нет входных данных) |
| `severity` | `blocking`, `warning` |
| `actual` | Фактическое значение: число, строка или список установленных флагов |
| `threshold` | Порог или допустимый список из профиля |
| `explanation` | Текст на языке запроса из `core/i18n` по ключу `rules.<code>.<status>` с подстановкой `actual` и `threshold` |

Итог: `not_eligible`, если есть `fail` у блокирующего правила. Иначе `eligible_with_warnings`, если есть `fail` у предупреждения. Иначе `eligible`. Оценка сохраняется в `rule_evaluations` вместе с версией профиля и снимком входа.

## 13. Модель риска

### 13.1. Данные

Команда `python -m app.cli train-risk-model --rows 5000 --seed 42` создаёт набор и обучает модель. Генератор в `scoring/dataset.py`:

1. Случайно, с заданным зерном, создаёт признаки заявок из правдоподобных распределений: суммы логнормальные, сроки равномерные в допустимых границах, отрасли с заданными долями.
2. Считает скрытый риск как линейную комбинацию признаков с коэффициентами, записанными в коде генератора и в карточке модели: риск растёт с долей фонда, отношением окупаемости к сроку, стоимостью рабочего места и падает с возрастом компании, собственным вкладом, текущей выручкой относительно стоимости проекта, приоритетной отраслью.
3. Добавляет шум и превращает риск в метку `problem` (1 означает проблемный исход) так, чтобы доля положительного класса была около 25%.
4. У 5% строк метка переворачивается, чтобы данные не были идеально разделимыми.

Одинаковые `rows` и `seed` дают одинаковый набор байт в байт. Набор на диск не сохраняется: он воспроизводится командой.

### 13.2. Признаки

| Признак | Формула | Тип |
|---|---|---|
| `fund_share` | `requested_amount / total_project_cost` | число |
| `log_requested_amount` | `ln(requested_amount)` | число |
| `investment_term_months` | как в заявке | число |
| `payback_to_term_ratio` | `payback_months / investment_term_months` | число |
| `company_age_years` | годы от `registration_date` до даты подачи | число |
| `log_employees_count` | `ln(1 + employees_count)` | число |
| `revenue_to_cost_ratio` | `current_annual_revenue / total_project_cost` | число |
| `projected_margin` | `projected_annual_net_profit / projected_annual_revenue` | число |
| `revenue_growth_ratio` | `projected_annual_revenue / max(current_annual_revenue, 1)`, не больше 20 | число |
| `own_contribution_share` | `own_contribution / total_project_cost` | число |
| `log_cost_per_job` | `ln(total_project_cost / max(new_jobs_count, 1))` | число |
| `is_priority_sector` | отрасль входит в приоритетные профиля | 0 или 1 |
| `sector` | код отрасли | категория |

Одна функция `build_features` в `scoring/features.py` используется и генератором, и расчётом оценки заявки. Расхождения между обучением и применением исключены.

### 13.3. Обучение

- Конвейер scikit-learn: `StandardScaler` для чисел, `OneHotEncoder(handle_unknown="ignore")` для `sector`, затем `LogisticRegression`.
- Разбиение: 80% обучение, 20% отложенная выборка, со стратификацией по метке и тем же зерном.
- Метрики на отложенной выборке: ROC-AUC, PR-AUC, показатель Брайера, таблица калибровки по 10 интервалам, матрица ошибок при пороге 0,5.
- Ориентир: `HistGradientBoostingClassifier` на тех же данных. Его метрики записываются рядом, в работе он не используется.
- Порог приёмки: ROC-AUC не ниже 0,75 (метрика M-7). Иначе команда завершается с ошибкой и модель не активируется.

### 13.4. Хранение версии

- Файл модели: `var/models/<version>.joblib`, рядом карточка `<version>.json`. Версия вида `risk-v1`, следующая `risk-v2`.
- Строка `risk_models`: версия, алгоритм, метрики, список признаков, параметры набора, путь и SHA-256 файла, признак активности.
- Файл модели в репозиторий не попадает. Он воспроизводится командой обучения, в том числе при размещении.
- Перед загрузкой файла проверяется его SHA-256 по записи в базе. Файл с чужой контрольной суммой не загружается: формат joblib исполняет код при чтении.
- Если активной модели нет, вкладка оценки риска показывает состояние «модель не обучена» и команду для обучения.

### 13.5. Объяснение

Для логистической регрессии логит оценки равен `b0 + Σ wi × zi`, где `zi` стандартизованное значение признака. Вклад признака: `wi × zi`. Вклады столбцов отрасли складываются в один вклад `sector`.

| Поле `risk_scores` | Содержимое |
|---|---|
| `score` | `sigmoid(b0 + Σ вкладов)` |
| `base_value` | `b0`, оценка средней заявки в логитах |
| `contributions` | Массив `{feature, value, contribution}`, отсортированный по модулю вклада |
| `band` | `low` при `score < 0.33`, `medium` при `score < 0.66`, иначе `high` |

Положительный вклад повышает риск, отрицательный снижает. Тест проверяет, что `sigmoid(base_value + сумма вкладов)` совпадает со `score` с точностью до 1e-9. В интерфейсе рядом с оценкой всегда показан текст: оценка получена моделью, обученной на синтетических данных, это подсказка, а не вердикт.

## 14. Генерация документов

### 14.1. Шаблоны

Каталог шаблонов: `TEMPLATES_DIR/<код профиля фонда>/`. Для профиля по умолчанию это `backend/templates/default/`.

| Файл | Отчёт | Библиотека | Содержимое |
|---|---|---|---|
| `export.xlsx` | `excel_export` | openpyxl | Листы `Application`, `Rules`, `Comparison`, `Risk` с заголовками и форматами |
| `memorandum.docx` | `memorandum` | python-docx | Разделы: компания, проект, финансы, проверка по правилам, оценка риска, резюме, заключение |
| `presentation.pptx` | `presentation` | python-pptx | Семь слайдов: титул, компания, проект, финансы, проверка по правилам, риск и резюме, заключение |
| `mapping.toml` | все | стандартная библиотека | Соответствие меток и источников, подписи разделов по языкам |

Шаблоны собственного нейтрального оформления, без логотипа и стиля фонда. На титуле и в нижнем колонтитуле стоит пометка «Прототип. Синтетические данные».

### 14.2. Подстановка

- Простая метка `{{путь}}` в тексте абзаца, ячейки или надписи заменяется значением. Форматирование окружающего текста сохраняется.
- Табличная метка `{{#rules.rows}}` в первой ячейке строки таблицы означает: размножить строку по числу элементов.
- Отсутствующее значение заменяется на «нет данных» на языке отчёта. Незаменённых меток в готовом файле не остаётся: это проверяет тест.
- Числа в Excel записываются числовыми ячейками с форматом, а не текстом.
- Язык отчёта берётся из запроса, по умолчанию `ru`.

### 14.3. Соответствие полей

| Метка | Источник |
|---|---|
| `{{application.number}}`, `{{application.submitted_at}}`, `{{application.decision_due_at}}` | `applications` |
| `{{company.legal_name}}`, `{{company.inn}}`, `{{company.registration_date}}`, `{{company.region}}`, `{{company.employees_count}}`, `{{company.director_full_name}}` | `applications.company_snapshot` |
| `{{project.title}}`, `{{project.sector}}`, `{{project.region}}`, `{{project.description}}`, `{{project.goals}}`, `{{project.new_jobs_count}}`, `{{project.implementation_months}}` | `applications`, справочники |
| `{{finance.total_project_cost}}`, `{{finance.requested_amount}}`, `{{finance.own_contribution}}`, `{{finance.other_financing}}`, `{{finance.fund_share_percent}}`, `{{finance.investment_term_months}}`, `{{finance.payback_months}}`, `{{finance.projected_annual_revenue}}`, `{{finance.projected_annual_net_profit}}`, `{{finance.exit_strategy}}` | `applications` |
| `{{rules.overall}}`, `{{#rules.rows}}` с колонками `code`, `status`, `actual`, `threshold`, `explanation` | последняя `rule_evaluations` |
| `{{#comparison.rows}}` с колонками `field`, `form_value`, `document_value`, `status`, `explanation` | `ai_analyses`, вид `comparison` |
| `{{risk.score}}`, `{{risk.band}}`, `{{risk.model_version}}`, `{{#risk.contributions}}` | последняя `risk_scores` |
| `{{ai.summary}}`, `{{#ai.strengths}}`, `{{#ai.weaknesses}}` | `ai_analyses`, вид `summary` |
| `{{conclusion.recommendation}}`, `{{conclusion.summary}}`, `{{conclusion.strengths}}`, `{{conclusion.risks}}`, `{{conclusion.conditions}}` | `conclusions` |
| `{{meta.generated_at}}`, `{{meta.generated_by}}`, `{{meta.fund_name}}`, `{{meta.disclaimer}}` | время формирования, пользователь, профиль фонда |

Модуль `reports` собирает один объект `ReportContext` из публичных интерфейсов других модулей и передаёт его всем трём генераторам. Отчёт формируется и без ИИ-анализа или оценки риска: соответствующие разделы содержат «нет данных».

## 15. Безопасность

### 15.1. Загружаемые файлы

| Проверка | Правило |
|---|---|
| Вид документа | Только значения из раздела 8.4 документа 01 |
| Расширение | `.pdf` для всех видов, `.xlsx` для `financial_model` и `other` |
| Сигнатура | PDF начинается с `%PDF-`. XLSX является ZIP-архивом с записью `[Content_Types].xml` и каталогом `xl/` |
| Макросы | Файлы `.xlsm` и архивы с `vbaProject.bin` отклоняются |
| Размер | Пределы раздела 8.4 документа 01. Тело запроса обрывается при превышении |
| Распакованный размер XLSX | Не больше 50 МБ |
| Страницы PDF | Не больше 300, иначе текст не извлекается |
| Количество | Не больше одного файла вида, кроме `other` (до пяти) |

- Имя на диске создаёт сервер: `STORAGE_DIR/<первые два символа ключа>/<storage_key>`. Исходное имя хранится только для показа и очищается от путей и управляющих символов.
- Каталог хранения лежит вне раздаваемых каталогов. Файл отдаётся только маршрутом скачивания после проверки прав, с заголовками `Content-Disposition: attachment` и `X-Content-Type-Options: nosniff`.
- Содержимое файлов не исполняется и не отображается в странице.

### 15.2. Защита от типовых атак

| Угроза | Мера |
|---|---|
| Внедрение SQL | Только запросы SQLAlchemy с параметрами. Сортировка по списку разрешённых полей |
| XSS | Отрисовка React с экранированием, `dangerouslySetInnerHTML` запрещён линтером. Тексты ИИ и пользователей выводятся как обычный текст |
| CSRF | `SameSite=Lax`, проверка `Origin`, обязательный заголовок `X-Requested-With` |
| Доступ к чужим объектам | Проверка владения в сервисе, единая функция доступа к заявке, тесты на каждую роль |
| Массовое присваивание | Отдельные схемы Pydantic на запрос с `extra="forbid"`. Поля `status`, `role`, `organization_id` из тела запроса не принимаются |
| Подбор паролей | Ограничение частоты, Argon2id, одинаковый ответ для неизвестного email |
| Перехват сессии | Cookie `HttpOnly` и `Secure`, замена токена обновления, отзыв всех сессий при повторном использовании |
| Внедрение инструкций в промпт | Текст документа передаётся как данные. Ответ ИИ проверяется схемой и никогда не запускает действий и не меняет статус |
| Раскрытие сведений в ошибках | Наружу уходит только код и безопасное сообщение, подробности в логе |
| Перебор идентификаторов | Идентификаторы UUID, недоступный объект возвращает 404 |
| Заголовки ответа | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy` с `frame-ancestors 'none'` |

### 15.3. Секреты

- Все секреты читаются из переменных окружения через `core/config.py`. Файл `.env` в `.gitignore`, в репозитории только `.env.example` без значений.
- Ключи провайдеров используются только на бэкенде. У фронтенда нет переменных с ключами, переменных с префиксом `NEXT_PUBLIC_` с секретами нет.
- Значения секретов маскируются в логах. Маршрут состояния провайдеров возвращает только признак «ключ задан».
- При `APP_ENV=production` приложение не запускается с `SECRET_KEY` по умолчанию, с `COOKIE_SECURE=false` и с пустым `ALLOWED_ORIGINS`.

### 15.4. Журнал действий

Сервис вызывает `audit.public.record(action, entity_type, entity_id, details)` в той же транзакции, что и само действие.

| Действие (`action`) | Когда |
|---|---|
| `auth.login`, `auth.login_failed`, `auth.logout`, `auth.password_reset` | Вход, неудачный вход, выход, сброс пароля |
| `user.created`, `user.role_changed`, `user.disabled`, `user.enabled`, `user.reset_link_issued` | Действия администратора над пользователями |
| `organization.updated` | Изменение профиля компании |
| `application.created`, `application.submitted`, `application.status_changed`, `application.withdrawn`, `application.assigned` | Жизненный цикл заявки |
| `info_request.created`, `info_request.answered`, `info_request.cancelled` | Запросы уточнений |
| `conclusion.saved`, `decision.made` | Заключение и решение |
| `document.uploaded`, `document.deleted`, `document.downloaded` | Документы |
| `rules.reevaluated` | Перезапуск проверки |
| `report.generated`, `report.downloaded` | Отчёты |
| `fund_profile.updated`, `reference.created`, `reference.updated` | Настройки фонда |
| `portfolio.metrics_updated`, `portfolio.exited` | Портфель |

В `details` не пишутся пароли, токены, текст документов и ответы ИИ.

## 16. Наблюдаемость

- Логи пишет `structlog`. Формат задаёт `LOG_FORMAT`: `json` (одна строка JSON на событие) или `console` (читаемый вид для разработки).
- Промежуточный слой запроса берёт идентификатор из заголовка `X-Request-ID`, если это корректный UUID, иначе создаёт новый. Идентификатор кладётся в контекст (`contextvars`), попадает в каждую строку лога, в заголовок ответа, в тело ошибки, в `audit_log.request_id`, в `jobs.request_id` и через задачу в `llm_calls.request_id`.

| Событие | Поля |
|---|---|
| `http.request` | `request_id`, `method`, `path`, `status`, `duration_ms`, `user_id`, `role` |
| `job.started`, `job.succeeded`, `job.failed`, `job.retry_scheduled` | `job_id`, `kind`, `attempt`, `application_id`, `duration_ms`, `error_code` |
| `llm.call` | `task`, `provider`, `model`, `outcome`, `chain_position`, `duration_ms`, `prompt_tokens`, `completion_tokens` |
| `app.error` | `request_id`, `error_code`, трассировка только в логе |

В логи не попадают тела запросов, пароли, токены, ключи, текст документов, промпты и ответы моделей. Маршрут `/health` отвечает без обращения к базе, `/health/ready` проверяет соединение с базой.

## 17. Конфигурация

Переменные окружения бэкенда (`backend/.env`, образец в `backend/.env.example`):

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `APP_ENV` | `development` | `development`, `test`, `production` |
| `DATABASE_URL` | `sqlite:///./var/akdf.db` | Строка подключения SQLAlchemy |
| `SECRET_KEY` | нет, обязательна вне `development` | Подпись токенов доступа |
| `ACCESS_TOKEN_TTL_MINUTES` | `15` | Срок токена доступа |
| `REFRESH_TOKEN_TTL_DAYS` | `14` | Срок токена обновления |
| `COOKIE_SECURE` | `true` | `false` только для локального HTTP |
| `ALLOWED_ORIGINS` | `http://localhost:3000` | Разрешённые значения `Origin` через запятую |
| `FRONTEND_URL` | `http://localhost:3000` | Основа ссылки восстановления доступа |
| `STORAGE_DIR` | `./var/storage` | Каталог файлов |
| `TEMPLATES_DIR` | `./templates` | Каталог шаблонов отчётов |
| `RISK_MODEL_DIR` | `./var/models` | Каталог файлов модели |
| `WORKER_MODE` | `embedded` | `embedded`, `external`, `off` |
| `JOB_POLL_INTERVAL_SECONDS` | `2` | Период опроса очереди |
| `JOB_LOCK_TIMEOUT_SECONDS` | `600` | Через сколько зависшая задача возвращается в очередь |
| `LLM_MODE` | `stub` | `stub` или `live` |
| `LLM_CONFIG_PATH` | `./config/llm.toml` | Провайдеры, модели, лимиты, цепочки |
| `LLM_REQUEST_TIMEOUT_SECONDS` | `60` | Таймаут одного вызова провайдера |
| `LLM_CACHE_TTL_DAYS` | `30` | Срок жизни кэша |
| `GEMINI_API_KEY` | пусто | Ключ Google AI Studio |
| `GROQ_API_KEY` | пусто | Ключ Groq |
| `OPENROUTER_API_KEY` | пусто | Ключ OpenRouter |
| `CEREBRAS_API_KEY` | пусто | Ключ Cerebras, провайдер выключен по умолчанию |
| `MISTRAL_API_KEY` | пусто | Ключ Mistral, провайдер выключен по умолчанию |
| `RATE_LIMIT_ENABLED` | `true` | Ограничение частоты запросов |
| `DEMO_USER_PASSWORD` | нет, обязательна для команды `seed` | Пароль демо-пользователей |
| `LOG_LEVEL` | `INFO` | Уровень логов |
| `LOG_FORMAT` | `console` | `console` или `json` |

Переменные окружения фронтенда (`frontend/.env.local`, образец в `frontend/.env.example`):

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `BACKEND_URL` | `http://localhost:8000` | Адрес бэкенда для прокси `/api/*` и серверных запросов. Только на сервере |

Значение `LLM_MODE=stub` по умолчанию означает, что проект запускается и показывается без ключей и без интернета.

## 18. Тестирование

| Уровень | Инструмент | Что покрывается |
|---|---|---|
| Модульные тесты бэкенда | pytest | Функции правил (оба исхода каждого правила, граничные значения 49% и 84 месяца), автомат (каждый переход и каждый запрещённый переход), шлюз (резервирование, паузы, лимиты, кэш, повторы проверки), очередь задач (захват, повтор, зависшая задача, идемпотентность), признаки и вклады модели риска, генераторы отчётов, проверка файлов |
| Тесты API бэкенда | pytest, тестовый клиент FastAPI | Каждый маршрут: успешный сценарий, ошибки проверки, доступ для каждой роли и для гостя, чужая организация |
| Тест архитектуры бэкенда | pytest | Границы модулей из раздела 5.3 |
| Модульные тесты фронтенда | Vitest, Testing Library | Схемы форм, шаги мастера, автосохранение, клиент API (обновление сессии, разбор ошибок), отображение состояний |
| Тесты переводов | Vitest | Равенство наборов ключей `ru`, `ky`, `en` |
| Сквозные тесты | Playwright | Полный путь заявки: регистрация, мастер, подача, разбор аналитиком, запрос и ответ, заключение, решение. Запуск с `LLM_MODE=stub` |
| Доступность | Playwright с проверкой axe | Экраны входа, мастера, карточки, доски, решения |

Целевое покрытие: модули `rules` и автомат заявок 100% строк, бэкенд в целом не ниже 80%.

Тестовые данные:

- База тестов: SQLite во временном файле, схема создаётся миграциями Alembic, каждый тест работает в транзакции с откатом.
- Объекты создаются фабриками в `tests/conftest.py` (`make_user`, `make_organization`, `make_application`), а не общими наборами.
- Время управляется подменой функции текущего времени из `core`, чтобы проверять сроки и паузы без ожидания.
- ИИ: `ScriptedAdapter` в модульных тестах, провайдер `stub` в тестах API и сквозных. Сеть в тестах запрещена.
- Фронтенд подменяет API через `msw`.

## 19. Локальный запуск и размещение

### 19.1. Локальный запуск

Нужны Python 3.13, `uv`, Node.js 24, `pnpm`. Команды появляются вместе с каркасом в день 2.

| Шаг | Каталог | Команда |
|---|---|---|
| Зависимости бэкенда | `backend` | `uv sync` |
| Файл окружения | `backend` | скопировать `.env.example` в `.env`, задать `SECRET_KEY` и `DEMO_USER_PASSWORD` |
| Миграции | `backend` | `uv run alembic upgrade head` |
| Демо-данные | `backend` | `uv run python -m app.cli seed` |
| Модель риска (с дня 9) | `backend` | `uv run python -m app.cli train-risk-model` |
| Запуск бэкенда | `backend` | `uv run uvicorn app.main:create_app --factory --reload --port 8000 --no-access-log` |
| Зависимости фронтенда | `frontend` | `pnpm install` |
| Запуск фронтенда | `frontend` | `pnpm dev` |

Интерфейс: `http://localhost:3000`. Описание API: `http://localhost:8000/docs`.

Проверки перед сдачей коммита:

| Сторона | Команды |
|---|---|
| Бэкенд | `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app tests`, `uv run pytest` |
| Фронтенд | `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build` |

### 19.2. Варианты бесплатного размещения

Размещение не входит в обязательный объём. Условия бесплатных тарифов площадок на дату написания не проверялись: они проверяются в день размещения.

| Часть | Требование | Кандидаты |
|---|---|---|
| Фронтенд | Сборка Next.js, переменная `BACKEND_URL` | Vercel |
| Бэкенд | Контейнер или процесс Python, один экземпляр, `WORKER_MODE=embedded` | Render, Koyeb, Fly.io |
| База | PostgreSQL, строка подключения в `DATABASE_URL` | Neon, Supabase |
| Файлы | Диск бесплатных площадок обычно не постоянный | Демо-документы и модель пересоздаются командами `seed` и `train-risk-model` при запуске |

Особенности: бесплатный бэкенд может засыпать, первый запрос после простоя долгий. Перед показом сервис нужно разбудить. Надёжный вариант показа: локальный запуск с `LLM_MODE=stub` и заранее прогретым кэшем.

## 20. Стандарты кода, коммиты, готовность задачи

### 20.1. Правила разработки

1. **Комментариев в коде нет.** Ни построчных, ни блочных, ни строк документации в функциях и классах. Код объясняет себя именами, типами и структурой. Всё, что требует пояснения, записывается в `docs/`. Правило действует и для файлов настроек, где формат допускает комментарии.
2. **Код пишется только по явной команде владельца** и только в объёме одного коммита из плана.
3. **Перед сдачей каждого коммита** запускаются сборка, тесты и линтеры. О результате сообщается честно, включая упавшие проверки.
4. **Коммит и отправка** выполняются по правилам раздела 20.3. Историю не переписывать, даты коммитов не менять.
5. **Файлы окружения и ключи** в репозиторий не попадают.
6. **Строгая типизация** на обеих сторонах. Без `any`, без `# type: ignore`, без `@ts-ignore`, без `eslint-disable` и `noqa`.
7. **Только синтетические данные.** Никаких реальных персональных данных и документов фонда.
8. **Зависимости** добавляются только после записи в ADR или согласования с владельцем.

### 20.2. Стандарты кода

| Область | Правило |
|---|---|
| Язык | Идентификаторы, имена файлов, сущностей, полей, маршрутов, статусов и сообщения коммитов на английском. Документы и тексты интерфейса по умолчанию на русском |
| Python | `ruff` для проверки и форматирования, длина строки 100. `mypy` в строгом режиме. Имена модулей и функций в `snake_case`, классов в `PascalCase` |
| Python, структура | Слои `router → service → repository`. Чужой модуль только через `public.py`. Функция делает одно дело и помещается на экран |
| Python, данные | На границах только схемы Pydantic. Модели SQLAlchemy наружу из сервиса не выходят |
| TypeScript | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. ESLint и Prettier. Файлы в `kebab-case`, компоненты в `PascalCase` |
| React | Функциональные компоненты. Серверные компоненты по умолчанию, `"use client"` только там, где нужны состояние или события |
| FSD | Правила импортов раздела 4.2, наружу только `index.ts` |
| Тексты интерфейса | Только через переводы, ключи добавляются сразу в `ru`, `ky`, `en` |
| Тесты | Лежат рядом с проверяемой частью: `backend/tests/**`, `frontend/src/**/*.test.ts(x)`. Имя теста описывает поведение |
| Ошибки | Только коды из раздела 5.4. Новый код сначала добавляется в документ |

### 20.3. Ветки и коммиты

| Ветка | Назначение |
|---|---|
| `prod` | Основная ветка, ветка по умолчанию на GitHub. В ней всегда состояние, которое можно показать |
| `dev` | Рабочая ветка. Все коммиты попадают сюда |

- Каждый коммит плана делается в `dev` и отправляется в `origin/dev`.
- В конце дня или перед показом владелец вливает `dev` в `prod` запросом на слияние на GitHub обычным слиянием, без сжатия коммитов и без перебазирования.
- Принудительная отправка (`push --force`), изменение истории и изменение дат коммитов запрещены.
- Коммит делается в день фактической работы.

Кто выполняет коммит: по решению владельца, принятому в день 1, команду коммита и отправки в `dev` выполняет Claude, но только после проверки изменения владельцем и его явной команды. Автор коммита владелец (его настройки git). Упоминаний ИИ в сообщении и в подписях коммита нет. Слияние в `prod` выполняет владелец. Это решение заменяет правило исходного промпта «коммиты делает только владелец своими руками» (вопрос Q-09 документа 01).

Требования к коммиту:

- Один коммит, одно законченное логическое изменение, которое описывается одной фразой.
- После каждого коммита проект собирается, линтеры и тесты проходят.
- Изменение читается и проверяется за 10–20 минут. Ориентир: до 300–400 изменённых строк без сгенерированных файлов и файлов блокировки. Если выходит больше, коммит делится на два с суффиксами `a` и `b`.
- Бэкенд и фронтенд в разных коммитах. Тесты в одном коммите с кодом, который они проверяют.
- Новая функция, рефакторинг и форматирование не смешиваются.
- Порядок внутри дня: модель и миграция, сервис и правила, API, интерфейс.

Сообщение коммита:

- Формат Conventional Commits: `тип(область): описание`. Английский язык, повелительное наклонение, строчные буквы, без точки в конце, заголовок до 72 символов.
- Коротко и по делу, как пишет человек. Без длинных тире. Тело сообщения не обязательно и добавляется, только если причина изменения не очевидна из заголовка.
- Типы: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `build`, `ci`.
- Область: имя модуля бэкенда или слайса фронтенда. Для общей инфраструктуры: `repo`, `backend`, `frontend`, `core`, `jobs`, `shared`, `i18n`, `e2e`.
- Пример: `feat(applications): add status state machine`.

### 20.4. Определение готовности коммита

1. Изменение соответствует строке плана и связанным требованиям `FR`.
2. Сборка, линтеры, проверка типов и тесты проходят на изменённой стороне.
3. Новая логика покрыта тестами в этом же коммите.
4. Нет комментариев, `any`, отключённых проверок, отладочного вывода.
5. Тексты интерфейса добавлены в три языка.
6. Если изменилось поведение, контракт, модель данных или зависимость, документы обновлены раньше кода.
7. Нет секретов и реальных данных.
8. Владелец проверил изменение по колонке «как проверить» плана и дал команду на коммит.

## 21. Связанные документы и правило сомнения

| Документ | Отвечает на вопрос |
|---|---|
| [01-product-context-and-requirements.md](01-product-context-and-requirements.md) | Что и зачем делаем |
| [02-technical-documentation.md](02-technical-documentation.md) (этот) | Как устроено и как делать |
| [03-delivery-plan.md](03-delivery-plan.md) | В каком порядке и какими коммитами |
| [../CLAUDE.md](../CLAUDE.md) | Краткие правила работы и порядок дня |

Правила:

1. Если нет уверенности в требовании, названии, контракте, статусе или архитектурном решении, нужно остановиться и перечитать соответствующий раздел документа до написания кода. Не действовать по памяти и не додумывать.
2. Если ответа в документах нет или документы противоречат друг другу, нельзя выбирать молча. Сначала предлагается правка документа, затем ожидается подтверждение владельца, затем меняется код.
3. Любое изменение поведения системы сначала вносится в документы, потом в код.
