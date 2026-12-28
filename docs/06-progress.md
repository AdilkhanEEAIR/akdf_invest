# AKDF Invest: отметки выполнения

Документ отвечает на вопрос «что из планов уже сделано». Отметки ставятся по истории коммитов ветки `dev`: коммит считается выполненным, если в истории есть коммит с сообщением из плана. Планы и порядок работы описаны в [03-delivery-plan.md](03-delivery-plan.md), [05-redesign-plan.md](05-redesign-plan.md) и [07-process-plan.md](07-process-plan.md); таблицы прогресса в них больше не заполняются, отметки ведутся здесь.

Обновлено: 2026-12-29.

## Сводка

| План | Всего коммитов | Готово | Осталось |
|---|---|---|---|
| [Основной план](03-delivery-plan.md) | 108 | 108 | 0 |
| [План редизайна](05-redesign-plan.md) | 58 | 58 | 0 |
| [План развития процесса](07-process-plan.md) | 58 | 58 | 0 |
| [План расширения](08-extension-plan.md) | 172 | 171 | 1 |

## 1. Основной план

| ID | Сообщение коммита | Коммит | Дата | Статус |
|---|---|---|---|---|
| D01-C1 | `docs: add product context and requirements` | `a7239f2` | 2026-12-11 | готово |
| D01-C2 | `docs: add technical documentation` | `d3442d9` | 2026-12-11 | готово |
| D01-C3 | `docs: add delivery plan` | `bd20e06` | 2026-12-11 | готово |
| D01-C4 | `docs: add claude working rules` | `b2f0194` | 2026-12-11 | готово |
| D02-C1 | `chore(repo): add gitignore, editorconfig and readme` | `cbfd045` | 2026-12-11 | готово |
| D02-C4 | `build(frontend): scaffold next app with strict typescript` | `b6a2a63` | 2026-12-11 | готово |
| D02-C5a | `feat(frontend): add fsd layers with import boundaries` | `7bb162c` | 2026-12-11 | готово |
| D02-C5b | `feat(shared): add tailwind and shadcn ui kit` | `77cf4f5` | 2026-12-11 | готово |
| D02-C6 | `feat(i18n): add ru, ky and en locales with switcher` | `c41ab33` | 2026-12-11 | готово |
| D02-C2a | `build(backend): scaffold fastapi app with health check` | `417099f` | 2026-12-11 | готово |
| D02-C2b | `feat(core): add unified error format with localized messages` | `3da63aa` | 2026-12-11 | готово |
| D02-C3 | `feat(core): add database session and migrations` | `016ba7e` | 2026-12-11 | готово |
| D02-C7a | `feat(shared): add api client and query provider` | `feae784` | 2026-12-11 | готово |
| D02-C7b | `feat(shared): add loading, empty, error and forbidden states` | `7262abd` | 2026-12-11 | готово |
| D03-C7 | `ci(repo): add lint, type check and test workflow` | `a9485c4` | 2026-12-12 | готово |
| D03-C1 | `feat(users): add user and organization models` | `817d3fb` | 2026-12-12 | готово |
| D03-C2a | `feat(auth): add password hashing and session tokens` | `c289fc1` | 2026-12-12 | готово |
| D03-C2b | `feat(users): add user and organization services` | `e357fed` | 2026-12-12 | готово |
| D03-C2c | `feat(auth): add registration, login and session refresh` | `455128d` | 2026-12-12 | готово |
| D03-C2d | `feat(auth): add create-user command` | `c4ec35c` | 2026-12-12 | готово |
| D03-C3 | `feat(auth): add auth routes and role guards` | `a4c25f7` | 2026-12-12 | готово |
| D03-C4 | `feat(organizations): add company and user profile api` | `0198e72` | 2026-12-12 | готово |
| D03-C5a | `feat(session): add session api and form fields` | `e135ff2` | 2026-12-12 | готово |
| D03-C5b | `feat(auth): add login page` | `e4e5cd7` | 2026-12-12 | готово |
| D03-C5c | `feat(auth): add registration form schema` | `da0a9af` | 2026-12-12 | готово |
| D03-C5d | `feat(auth): add register page` | `2e74b3c` | 2026-12-12 | готово |
| D03-C6a | `feat(session): add session refresh, logout and sign-in redirect` | `3b8d305` | 2026-12-12 | готово |
| D03-C6b | `feat(session): add role cabinets and route protection` | `95a6f15` | 2026-12-12 | готово |
| D04-C1 | `feat(rules): add fund profile and reference data` | `012abf0` | 2026-12-12 | готово |
| D04-C2 | `feat(rules): add rule engine with evaluators` | `00b3689` | 2026-12-12 | готово |
| D04-C3 | `feat(applications): add application model` | `e94acc5` | 2026-12-12 | готово |
| D04-C4 | `feat(applications): add status state machine` | `943a58c` | 2026-12-12 | готово |
| D04-C5a | `feat(rules): store rule evaluations in three languages` | `153b540` | 2026-12-12 | готово |
| D04-C5b | `feat(applications): add draft creation and editing` | `494e4b1` | 2026-12-12 | готово |
| D04-C5c | `feat(applications): add submission with prescreening` | `52710f1` | 2026-12-12 | готово |
| D04-C5d | `feat(applications): add application api with prescreening` | `9e6206b` | 2026-12-12 | готово |
| D04-C6 | `feat(rules): add public precheck and fund conditions api` | `e2a9c68` | 2026-12-12 | готово |
| D04-C7a | `feat(home): add fund conditions block` | `95d5830` | 2026-12-12 | готово |
| D04-C7b | `feat(precheck): add precheck page` | `9b87a04` | 2026-12-12 | готово |
| D04-C8a | `feat(organizations): require company region` | `16de709` | 2026-12-12 | готово |
| D04-C8b | `feat(auth): add region to registration` | `0ef8127` | 2026-12-12 | готово |
| D05-C1 | `feat(applications): add draft autosave with versioning` | `51a55ba` | 2026-12-12 | готово |
| D05-C2a | `feat(entities): add organization and application entities` | `5b11739` | 2026-12-12 | готово |
| D05-C2b | `feat(company-profile): add company profile page` | `d4c9bde` | 2026-12-12 | готово |
| D05-C2c | `feat(application-wizard): add wizard shell and company step` | `4dab2ec` | 2026-12-12 | готово |
| D05-C3 | `feat(application-wizard): add project step` | `4400e13` | 2026-12-12 | готово |
| D05-C4 | `feat(application-wizard): add finance step with rule hints` | `82ddaff` | 2026-12-12 | готово |
| D05-C5a | `fix(applications): check text length on step change and submit` | `96def24` | 2026-12-12 | готово |
| D05-C5b | `feat(application-wizard): add autosave with status indicator` | `5661c95` | 2026-12-12 | готово |
| D05-C5c | `feat(application-wizard): add review step and submit` | `372eeda` | 2026-12-12 | готово |
| D05-C6 | `feat(applicant-overview): add application list` | `212175d` | 2026-12-12 | готово |
| D05-C7 | `feat(applicant-application): add card with status timeline` | `1902e01` | 2026-12-12 | готово |
| D06-C1 | `feat(applications): add info requests and notifications` | `63227d9` | 2026-12-12 | готово |
| D06-C2a | `feat(applications): add review, committee and decision api` | `372ab3b` | 2026-12-12 | готово |
| D06-C2b | `feat(applications): add pipeline and list filters` | `002c94e` | 2026-12-12 | готово |
| D06-C3a | `feat(analyst-pipeline): add pipeline board` | `4d615e6` | 2026-12-12 | готово |
| D06-C3b | `feat(analyst-applications): add filtered application list` | `9cf2fee` | 2026-12-12 | готово |
| D06-C4 | `feat(application-card): add analyst card with tabs` | `7ce1dba` | 2026-12-12 | готово |
| D06-C5a | `feat(application-card): add comments and info requests` | `a886520` | 2026-12-12 | готово |
| D06-C5b | `feat(application-card): add conclusion, committee and notifications` | `9d2827a` | 2026-12-12 | готово |
| D06-C6 | `feat(board-queue): add decision queue and decision form` | `5bbba0d` | 2026-12-12 | готово |
| D06-C7 | `feat(core): add demo data seed command` | `ad41571` | 2026-12-12 | готово |
| D07-C1 | `feat(documents): add upload api with file validation` | `a39edae` | 2026-12-12 | готово |
| D07-C2 | `feat(document-upload): add documents step and tab` | `6e6721d` | 2026-12-12 | готово |
| D07-C3 | `feat(jobs): add database job queue with retries` | `7f090e0` | 2026-12-12 | готово |
| D07-C4 | `feat(documents): extract pdf text in background` | `129a80c` | 2026-12-12 | готово |
| D07-C5a | `feat(documents): add synthetic demo documents` | `f574cf4` | 2026-12-12 | готово |
| D07-C5b | `feat(documents): require business plan and financial model` | `f588f4d` | 2026-12-12 | готово |
| D07-C5c | `feat(document-upload): mark required documents` | `18b5e48` | 2026-12-12 | готово |
| D07-C6 | `feat(ai): add llm gateway core with stub provider` | `84123b3` | 2026-12-12 | готово |
| D07-C7 | `feat(ai): add gemini adapter` | `c46754f` | 2026-12-12 | готово |
| D08-C1 | `feat(ai): add groq, openrouter, cerebras and mistral adapters` | `bcb854d` | 2026-12-12 | готово |
| D08-C2 | `feat(ai): add fallback chains and rate limit tracking` | `44fd156` | 2026-12-12 | готово |
| D08-C3 | `feat(ai): add response cache and call log api` | `dfa386a` | 2026-12-12 | готово |
| D08-C4a | `feat(ai): add indicator extraction` | `7b2c898` | 2026-12-12 | готово |
| D08-C4b | `feat(ai): add sector and prohibited activity classification` | `7868ceb` | 2026-12-12 | готово |
| D08-C5 | `feat(ai): add comparison, summary and analysis api` | `ae71f76` | 2026-12-12 | готово |
| D08-C6 | `feat(ai-analysis-panel): add ai analysis tab` | `a1798c1` | 2026-12-12 | готово |
| D08-C7a | `feat(ai): add comparison route` | `6aa5750` | 2026-12-12 | готово |
| D08-C7b | `feat(comparison-table): add form versus documents screen` | `f3dfa16` | 2026-12-12 | готово |
| D09-C1 | `feat(scoring): add synthetic dataset generator` | `c558c23` | 2026-12-12 | готово |
| D09-C2 | `feat(scoring): add model training and registry` | `7c2034d` | 2026-12-12 | готово |
| D09-C3 | `feat(scoring): add risk scoring with contributions` | `1e2937e` | 2026-12-12 | готово |
| D09-C4 | `feat(scoring): add risk score api and job` | `d3c9be2` | 2026-12-12 | готово |
| D09-C5 | `feat(risk-score-panel): add risk tab with contributions` | `49517c5` | 2026-12-12 | готово |
| D09-C6 | `feat(audit): add audit log and record key actions` | `d99d51d` | 2026-12-12 | готово |
| D09-C7 | `feat(applications): move prescreening and deadlines to jobs` | `640c2df` | 2026-12-12 | готово |
| D10-C1 | `feat(reports): add report jobs and excel export` | `27ecc97` | 2026-12-13 | готово |
| D10-C2 | `feat(reports): add memorandum from docx template` | `f0bf1c0` | 2026-12-13 | готово |
| D10-C3 | `feat(reports): add presentation from pptx template` | `6fab4e1` | 2026-12-13 | готово |
| D10-C4 | `feat(reports-panel): add document generation screen` | `ffe003e` | 2026-12-13 | готово |
| D10-C5 | `feat(admin): add admin api` | `ae73595` | 2026-12-13 | готово |
| D10-C6 | `feat(admin-users): add users and references pages` | `1765bd7` | 2026-12-13 | готово |
| D10-C7 | `feat(admin-fund-profile): add fund profile, ai and audit pages` | `b4cee0d` | 2026-12-13 | готово |
| D11-C1 | `feat(portfolio): add portfolio projects on approval` | `4f75f37` | 2026-12-13 | готово |
| D11-C2 | `feat(portfolio): add plan versus fact, signals and summary` | `543f30d` | 2026-12-13 | готово |
| D11-C3 | `feat(portfolio-dashboard): add portfolio dashboard and project page` | `3b5b5ac` | 2026-12-13 | готово |
| D11-C4 | `feat(portfolio-map): add map and public results page` | `0f1f8fc` | 2026-12-13 | готово |
| D11-C5 | `feat(assistant): add fund rules assistant api` | `c954ded` | 2026-12-13 | готово |
| D11-C6 | `feat(assistant-widget): add assistant chat` | `df502f2` | 2026-12-13 | готово |
| D12-C1 | `feat(auth): add password reset flow` | `fc2a934` | 2026-12-15 | готово |
| D12-C2 | `feat(auth): add password reset and profile pages` | `8f4aafa` | 2026-12-15 | готово |
| D12-C2a | `fix(ai): make live analysis reliable` | `1be4459` | 2026-12-15 | готово |
| D12-C3 | `test(e2e): add full application path scenario` | `d01369c` | 2026-12-15 | готово |
| D12-C4 | `fix(frontend): fix accessibility findings` | `92e3c7d` | 2026-12-16 | готово |
| D12-C5 | `chore(i18n): complete ky and en translations` | `6432a96` | 2026-12-16 | готово |
| D12-C6 | `docs(repo): add setup guide and demo script` | `b5fbf2a` | 2026-12-16 | готово |
| D12-C7 | `fix(<область>): <что исправлено>` | `dd16241`, `166b076`, `c3230e1`, `27adbba`, `b9eb026`, `946a8b2` | 2026-12-16 | готово |

## 2. План редизайна

| ID | Сообщение коммита | Коммит | Дата | Статус |
|---|---|---|---|---|
| R1-C1 | `docs: add redesign design system decisions` | `11c603e` | 2026-12-13 | готово |
| R1-C2 | `feat(ui): add burgundy design tokens and fonts` | `d8d3f43` | 2026-12-13 | готово |
| R1-C3 | `feat(ui): restyle base components with feedback states` | `9212fc9` | 2026-12-13 | готово |
| R1-C4 | `feat(ui): add overlays, toasts and motion helpers` | `42520fd` | 2026-12-13 | готово |
| R1-C5 | `feat(ui): add icons, logo mark and empty state art` | `00842cb` | 2026-12-13 | готово |
| R2-C1 | `feat(app-header): redesign public header and footer` | `93cde2d` | 2026-12-13 | готово |
| R2-C2 | `feat(home): add hero with route map and live figures` | `0759203` | 2026-12-13 | готово |
| R2-C3 | `feat(home): add how it works, conditions and sectors` | `7c61d8a` | 2026-12-13 | готово |
| R2-C4 | `feat(precheck): redesign precheck with threshold bars` | `46646b0` | 2026-12-13 | готово |
| R2-C5 | `feat(public-results): redesign results page` | `80c6cd6` | 2026-12-13 | готово |
| R2-C6 | `feat(auth): redesign sign in and registration screens` | `7e9e71f` | 2026-12-13 | готово |
| R2-C7 | `feat(ui): add not found and forbidden pages` | `2b2fdad` | 2026-12-13 | готово |
| R3-C1 | `feat(cabinet-layout): redesign cabinet shell` | `7d257ae` | 2026-12-13 | готово |
| R3-C2 | `feat(applicant-overview): redesign applicant pages` | `bb7b792` | 2026-12-13 | готово |
| R3-C3 | `feat(application-wizard): redesign wizard and uploads` | `a6764d8` | 2026-12-13 | готово |
| R3-C4 | `feat(application-pipeline): redesign board and list` | `ae6646a` | 2026-12-13 | готово |
| R3-C5a | `feat(analyst-application): redesign card header and summary` | `674bf3e` | 2026-12-13 | готово |
| R3-C5b | `feat(analyst-application): redesign analysis, risk and reports` | `d050e06` | 2026-12-13 | готово |
| R3-C6 | `feat(board-application): redesign board pages` | `b8d24c5` | 2026-12-13 | готово |
| R3-C7 | `feat(portfolio-dashboard): redesign portfolio pages` | `ef01197` | 2026-12-13 | готово |
| R4-C1 | `feat(admin-users): redesign users and references` | `5525956` | 2026-12-13 | готово |
| R4-C2 | `feat(admin-fund-profile): redesign admin settings pages` | `4a6dece` | 2026-12-13 | готово |
| R4-C3 | `feat(assistant-widget): redesign assistant and toasts` | `e9e7075` | 2026-12-13 | готово |
| R5-C1 | `feat(ui): add dark theme tokens` | `7f14f1a` | 2026-12-13 | готово |
| R5-C2 | `feat(theme-switch): add theme switch` | `fe713ba` | 2026-12-13 | готово |
| R5-C3 | `feat(a11y): add low vision settings` | `79c82d1` | 2026-12-14 | готово |
| R5-C4 | `feat(a11y-toolbar): add low vision toolbar` | `7034dc9` | 2026-12-14 | готово |
| R5-C5 | `fix(ui): adapt layouts to large text` | `e73255b` | 2026-12-14 | готово |
| R5-C6 | `fix(ui): tune motion after audit` | `aeb98f3` | 2026-12-14 | готово |
| R5-C7 | `fix(ui): meet contrast and keyboard requirements` | `81bd93a` | 2026-12-14 | готово |
| R5-C8 | `docs: record redesign results` | `5cb30c9` | 2026-12-14 | готово |
| R6-C1 | `feat(ui): use the fund logo across the site` | `63c3c7c` | 2026-12-14 | готово |
| R6-C2 | `feat(home): add particle bridge hero` | `0c13d1e` | 2026-12-14 | готово |
| R6-C3 | `feat(locale-switch): pick the language from a dropdown` | `d65f011` | 2026-12-14 | готово |
| R6-C4 | `feat(home): add figure cards and rounded call to action` | `c262661` | 2026-12-14 | готово |
| R6-C5 | `feat(home): animate how it works steps` | `f7805dd` | 2026-12-14 | готово |
| R6-C6 | `fix(home): keep step numbers inside the card` | `f1195ff` | 2026-12-14 | готово |
| R6-C7 | `feat(a11y-mode): show low vision settings in a header dropdown` | `21e218a` | 2026-12-14 | готово |
| R6-C8 | `fix(a11y-mode): reflow layouts like browser zoom` | `bbb020c` | 2026-12-14 | готово |
| R6-C9 | `feat(fund-conditions): add animated deal panel with cost slider` | `d2d6da3` | 2026-12-14 | готово |
| R6-C10 | `feat(fund-conditions): animate term and decision cards` | `4f0fb51` | 2026-12-14 | готово |
| R6-C11 | `feat(home): show sectors with licensed photos` | `d4decf7` | 2026-12-14 | готово |
| R6-C12 | `feat(ui): use the fund mark as the site icon` | `11f4108` | 2026-12-14 | готово |
| R6-C13 | `fix(portfolio-map): zoom maps with the mouse wheel` | `633b795` | 2026-12-14 | готово |
| R6-C14 | `feat(public-results): animate sector bars` | `0991c68` | 2026-12-14 | готово |
| R6-C15 | `fix(a11y-mode): show the header button as an icon only` | `e22d5a7` | 2026-12-14 | готово |
| R6-C16 | `fix(portfolio-map): hide the map attribution` | `314ad28` | 2026-12-14 | готово |
| R6-C17 | `feat(auth): redesign sign-in and sign-up screens` | `4abb3c5` | 2026-12-14 | готово |
| R6-C18 | `fix(app-header): fit the header on phones` | `bed95bf` | 2026-12-14 | готово |
| R6-C19 | `feat(auth): mark completed registration sections` | `0912b4a` | 2026-12-14 | готово |
| R6-C20 | `feat(portfolio-map): style point tooltips and zoom buttons` | `d1ebae2` | 2026-12-15 | готово |
| R6-C21 | `feat(ui): style every select like the site menus` | `b94dcde` | 2026-12-15 | готово |
| R6-C22 | `feat(ui): show error codes instead of error art` | `86215e1` | 2026-12-15 | готово |
| R6-C23 | `fix(assistant): talk naturally and know how the platform works` | `0b2bc09` | 2026-12-15 | готово |
| R6-C24 | `fix(assistant-chat): send on Enter and keep messages inside the panel` | `0c98cdc` | 2026-12-15 | готово |
| R6-C25 | `feat(auth): restrict registration inputs to valid characters` | `6576963` | 2026-12-15 | готово |
| R6-C26 | `feat(assistant): read attached pdf and docx files` | `df556aa` | 2026-12-15 | готово |
| R6-C27 | `feat(assistant-chat): attach a document to a question` | `50e80e9` | 2026-12-15 | готово |

## 3. План развития процесса

| ID | Сообщение коммита | Коммит | Дата | Статус |
|---|---|---|---|---|
| F-C1 | `docs: describe sign-out, header and confirmations` | `269016d` | 2026-12-17 | готово |
| F-C2 | `fix(session): reset cached data on sign-out and sign-in` | `06c0c3c` | 2026-12-17 | готово |
| F-C3 | `feat(app-header): show the user name and role` | `6bd2457` | 2026-12-17 | готово |
| F-C4 | `feat(logout): tell the user they signed out` | `9b52d8c` | 2026-12-17 | готово |
| F-C5 | `feat(application-card): confirm risky review actions` | `60a3df3` | 2026-12-17 | готово |
| F-C6 | `feat(user-manage): confirm risky admin actions` | `1d9eed4` | 2026-12-17 | готово |
| F-C7 | `fix(frontend): fix layout bugs found in the cabinets` | `90ab765` | 2026-12-17 | готово |
| F-C8 | `test(e2e): cover sign-out and a second role` | `bc9b482` | 2026-12-17 | готово |
| P1-C1 | `docs: align fund rules with the published conditions` | `13728d6` | 2026-12-16 | готово |
| P1-C2 | `feat(rules): check investment amount and own contribution` | `36506b3` | 2026-12-16 | готово |
| P1-C3 | `feat(rules): extend sectors to the published list` | `ee60cd0` | 2026-12-16 | готово |
| P1-C4 | `feat(precheck-form): ask for own contribution` | `d84c1a4` | 2026-12-16 | готово |
| P1-C5 | `feat(fund-conditions): show amount limits and own share` | `838df3b` | 2026-12-16 | готово |
| P1-C6 | `fix(seed): match demo data with the new rules` | `a99e1bc` | 2026-12-17 | готово |
| P1-C7 | `docs: describe review stages and deadlines` | `917f3b1` | 2026-12-17 | готово |
| P1-C8 | `feat(rules): add review route and working calendar` | `88122b1` | 2026-12-21 | готово |
| P2-C1 | `feat(applications): track review stages` | `509ed2d` | 2026-12-21 | готово |
| P2-C2 | `feat(applications): add stage routes and deadline notices` | `b4924e9` | 2026-12-21 | готово |
| P2-C3 | `feat(application-card): show the review path` | `f9df072` | 2026-12-23 | готово |
| P2-C4 | `feat(application-pipeline): group by review stage` | `ab96ae3` | 2026-12-23 | готово |
| P2-C5 | `feat(fund-profile-edit): edit review route` | `68eeaa1` | 2026-12-23 | готово |
| P2-C6 | `feat(seed): spread demo applications over stages` | `201d1a4` | 2026-12-23 | готово |
| P2-C7 | `docs: describe the document checklist` | `f1cfa30` | 2026-12-23 | готово |
| P2-C8 | `feat(documents): add document checklist` | `89e8eb4` | 2026-12-23 | готово |
| P3-C1 | `feat(documents): accept or return each document` | `5c7faf4` | 2026-12-23 | готово |
| P3-C2 | `feat(document-review): review documents one by one` | `35b2c92` | 2026-12-23 | готово |
| P3-C3 | `feat(document-upload): upload into checklist items` | `195281a` | 2026-12-23 | готово |
| P3-C4 | `feat(reference-manage): edit document requirements` | `084330a` | 2026-12-23 | готово |
| P3-C5 | `docs: describe board voting and protocol` | `731f7f5` | 2026-12-23 | готово |
| P3-C6 | `feat(applications): decide by board voting` | `2a79814` | 2026-12-23 | готово |
| P3-C7 | `feat(applications): return an application for rework` | `e422ad8` | 2026-12-23 | готово |
| P3-C8 | `feat(reports): generate the board protocol` | `1e7d0e6` | 2026-12-23 | готово |
| P4-C1 | `feat(board-vote): add voting screen` | `a1334f8` | 2026-12-23 | готово |
| P4-C2 | `feat(seed): add board members and open votes` | `5f2319b` | 2026-12-23 | готово |
| P4-C3 | `feat(decision-queue): show votes waiting for me` | `927501b` | 2026-12-23 | готово |
| P4-C4 | `docs: describe the management overview` | `b1d81e3` | 2026-12-23 | готово |
| P4-C5 | `feat(applications): add management overview` | `9b3b4f3` | 2026-12-23 | готово |
| P4-C6 | `feat(management-overview): add overview page` | `2830dbf` | 2026-12-23 | готово |
| P4-C7 | `feat(reports): export the overview to Excel` | `eb5038a` | 2026-12-23 | готово |
| P4-C8 | `docs: describe plan completeness and model checks` | `14ca75e` | 2026-12-23 | готово |
| P5-C1 | `feat(documents): check the financial model file` | `afd5615` | 2026-12-23 | готово |
| P5-C2 | `feat(ai): read the model and run stress cases` | `f65b2b5` | 2026-12-23 | готово |
| P5-C3 | `feat(ai): check business plan completeness` | `71f758e` | 2026-12-23 | готово |
| P5-C4 | `feat(ai-analysis-panel): show model and plan checks` | `15837eb` | 2026-12-23 | готово |
| P5-C5 | `feat(seed): add demo models for the new checks` | `d9ac66b` | 2026-12-23 | готово |
| P5-C6 | `test(e2e): cover stages, checklist and voting` | `8e1a0ab` | 2026-12-23 | готово |
| P5-C7 | `fix(frontend): fix accessibility of process screens` | `9237fba` | 2026-12-23 | готово |
| P5-C8 | `docs(repo): update the demo script` | `d93e8f6` | 2026-12-23 | готово |
| K-C1 | `docs: add cabinet redesign spec` | `bfeb2d0` | 2026-12-23 | готово |
| K-C2 | `feat(cabinet-layout): rebuild the cabinet shell` | `3d1e8d8` | 2026-12-23 | готово |
| K-C3 | `feat(applicant-overview): redesign the applicant cabinet` | `ebc451e` | 2026-12-23 | готово |
| K-C4 | `feat(application-wizard): redesign the application wizard` | `138d7ce` | 2026-12-24 | готово |
| K-C5 | `feat(application-pipeline): redesign the analyst board` | `2e53130` | 2026-12-24 | готово |
| K-C6 | `feat(application-card): redesign the analyst card` | `ebfed78` | 2026-12-24 | готово |
| K-C7 | `feat(decision-queue): redesign the board cabinet` | `b52a79a` | 2026-12-24 | готово |
| K-C8 | `feat(admin): redesign the admin cabinet` | `6ceccd7` | 2026-12-24 | готово |
| K-C9 | `feat(portfolio-dashboard): redesign the portfolio` | `c8774cc` | 2026-12-24 | готово |
| K-C10 | `fix(frontend): check cabinets in both themes` | `7fb55ac` | 2026-12-24 | готово |

## 4. План расширения

Блоки записываются сюда, когда начинаются. Остальные перечислены в [плане](08-extension-plan.md).

| ID | Сообщение коммита | Коммит | Дата | Статус |
|---|---|---|---|---|
| E1-C1 | `docs: describe the personal task list` | `a27f960` | 2026-12-25 | готово |
| E1-C2 | `feat(applications): collect personal tasks` | `06df125` | 2026-12-25 | готово |
| E1-C3 | `feat(my-tasks): add personal task page` | `78a9e0c` | 2026-12-25 | готово |
| E2-C1 | `docs: describe the contact log` | `6a6f187` | 2026-12-25 | готово |
| E2-C2 | `feat(applications): add contact log` | `da5c630` | 2026-12-25 | готово |
| E2-C3 | `feat(contact-log): log calls and meetings` | `657cf8e` | 2026-12-25 | готово |
| E3-C1 | `docs: describe the conclusion draft` | `6d6eda3` | 2026-12-25 | готово |
| E3-C2 | `feat(ai): draft the analyst conclusion` | `8cf7d73` | 2026-12-25 | готово |
| E3-C3 | `feat(conclusion-edit): insert the suggested draft` | `025af6a` | 2026-12-25 | готово |
| E4-C1 | `docs: describe questions passed to staff` | `4b85d02` | 2026-12-25 | готово |
| E4-C2 | `feat(assistant): pass questions to staff` | `794e345` | 2026-12-25 | готово |
| E4-C3 | `feat(assistant-chat): offer to ask a person` | `baf0e20` | 2026-12-25 | готово |
| E4-C4 | `feat(support-questions): answer visitor questions` | `4436feb` | 2026-12-25 | готово |
| E5-C1 | `docs: describe related applications` | `2c85c04` | 2026-12-26 | готово |
| E5-C2 | `feat(applications): find related applications` | `456c195` | 2026-12-26 | готово |
| E5-C3 | `feat(application-card): show company history` | `c160cac` | 2026-12-26 | готово |
| E6-C1 | `docs: describe the event calendar` | `9fe8851` | 2026-12-26 | готово |
| E6-C2 | `feat(calendar): add event feed and subscription` | `73877b1` | 2026-12-26 | готово |
| E6-C3 | `feat(event-calendar): add month and list views` | `9e8e964` | 2026-12-26 | готово |
| E7-C1 | `docs: describe expert opinions` | `180add6` | 2026-12-26 | готово |
| E7-C2 | `feat(users): add expert role` | `3e58f13` | 2026-12-26 | готово |
| E7-C3 | `feat(applications): request expert opinions` | `90aa457` | 2026-12-26 | готово |
| E7-C4 | `feat(expert-queue): add expert workspace` | `8e873b2` | 2026-12-26 | готово |
| E7-C5 | `feat(application-card): show expert opinions` | `6f070be` | 2026-12-26 | готово |
| E8-C1 | `docs: describe board meetings` | `8da4e48` | 2026-12-26 | готово |
| E8-C2 | `feat(applications): plan board meetings` | `9724c67` | 2026-12-26 | готово |
| E8-C3 | `feat(applications): record dissenting opinions` | `f13525c` | 2026-12-26 | готово |
| E8-C4 | `feat(reports): generate agenda and extract` | `2f5d11e` | 2026-12-26 | готово |
| E8-C5 | `feat(board-meetings): add meeting page` | `8c40c0d` | 2026-12-26 | готово |
| E9-C1 | `docs: describe the extended company profile` | `ad0193b` | 2026-12-26 | готово |
| E9-C2 | `feat(organizations): add owners and management` | `dbdf9c5` | 2026-12-26 | готово |
| E9-C3 | `feat(company-edit): edit owners and management` | `f66d538` | 2026-12-26 | готово |
| E9-C4 | `feat(application-card): show owners and management` | `b212c86` | 2026-12-26 | готово |
| E10-C1 | `docs: describe applications entered by staff` | `376275f` | 2026-12-26 | готово |
| E10-C2 | `feat(applications): enter applications for companies` | `a8a7ce6` | 2026-12-26 | готово |
| E10-C3 | `feat(application-wizard): support staff entry` | `80aa9f5` | 2026-12-26 | готово |
| E11-C1 | `docs: describe outgoing emails` | `3ddff31` | 2026-12-26 | готово |
| E11-C2 | `feat(users): queue outgoing emails` | `6b89604` | 2026-12-26 | готово |
| E11-C3 | `feat(users): add email templates` | `7138a56` | 2026-12-26 | готово |
| E11-C4 | `feat(reports): generate the decision letter` | `2ef6464` | 2026-12-26 | готово |
| E11-C5 | `feat(profile-edit): choose email notifications` | `34e3bde` | 2026-12-26 | готово |
| E12-C1 | `docs: describe the project dossier` | `8c21f96` | 2026-12-26 | готово |
| E12-C2 | `feat(reports): build the project dossier` | `fe0acc8` | 2026-12-26 | готово |
| E12-C3 | `feat(reports-panel): download the dossier` | `e008bc3` | 2026-12-26 | готово |
| E13-C1 | `docs: describe management reports` | `1cbda51` | 2026-12-26 | готово |
| E13-C2 | `feat(applications): calculate deadline discipline` | `12adf75` | 2026-12-26 | готово |
| E13-C3 | `feat(reports): build the monthly pack` | `7d91555` | 2026-12-26 | готово |
| E13-C4 | `feat(management-overview): add reports tab` | `f81265d` | 2026-12-26 | готово |
| E14-C1 | `docs: describe project obligations` | `1a01d0a` | 2026-12-26 | готово |
| E14-C2 | `feat(portfolio): track obligations` | `9dd9b98` | 2026-12-26 | готово |
| E14-C3 | `feat(portfolio): alert on overdue obligations` | `2e5ea30` | 2026-12-26 | готово |
| E14-C4 | `feat(obligation-manage): track project conditions` | `c49be7f` | 2026-12-26 | готово |
| E14-C5 | `feat(applicant-project): submit obligation proofs` | `d59e8e0` | 2026-12-26 | готово |
| E15-C1 | `docs: describe contract drafting` | `aab4e6e` | 2026-12-26 | готово |
| E15-C2 | `feat(contracts): add contract lifecycle` | `66f7fa2` | 2026-12-26 | готово |
| E15-C3 | `feat(contracts): build drafts from templates` | `5bc613b` | 2026-12-26 | готово |
| E15-C4 | `feat(contracts): approve contracts in order` | `568f87e` | 2026-12-26 | готово |
| E15-C5 | `feat(contract-manage): prepare and approve drafts` | `24b0cce` | 2026-12-26 | готово |
| E15-C6 | `feat(contracts): compare contract versions` | `ad0db1f` | 2026-12-26 | готово |
| E16-C1 | `docs: describe funding tranches` | `771db6e` | 2026-12-26 | готово |
| E16-C2 | `feat(portfolio): plan funding tranches` | `df3d0e3` | 2026-12-26 | готово |
| E16-C3 | `feat(portfolio): release tranches by conditions` | `6e4afd5` | 2026-12-26 | готово |
| E16-C4 | `feat(tranche-manage): plan and release tranches` | `267983b` | 2026-12-26 | готово |
| E16-C5 | `feat(portfolio-dashboard): show funds released` | `c5cda02` | 2026-12-26 | готово |
| E17-C1 | `docs: describe project monitoring` | `bef7fa2` | 2026-12-26 | готово |
| E17-C2 | `feat(portfolio): collect company reports` | `32d31bf` | 2026-12-26 | готово |
| E17-C3 | `feat(portfolio): record site visits` | `1e59653` | 2026-12-26 | готово |
| E17-C4 | `feat(applicant-project): submit quarterly reports` | `605b5f3` | 2026-12-26 | готово |
| E17-C5 | `feat(portfolio-project): review reports and visits` | `92d46e1` | 2026-12-26 | готово |
| E17-C6 | `feat(seed): add monitoring history` | `5c50dda` | 2026-12-26 | готово |
| E18-C1 | `docs: describe project exit and returns` | `3f1b4ab` | 2026-12-26 | готово |
| E18-C2 | `feat(portfolio): calculate actual returns` | `e53f6a4` | 2026-12-26 | готово |
| E18-C3 | `feat(portfolio-exit): plan share buyout` | `b821b77` | 2026-12-26 | готово |
| E18-C4 | `feat(portfolio-dashboard): show returns by project` | `0ad91ec` | 2026-12-26 | готово |
| E19-C1 | `docs: describe assignments and substitution` | `161817b` | 2026-12-27 | готово |
| E19-C2 | `feat(assignments): add staff assignments` | `956fe64` | 2026-12-27 | готово |
| E19-C3 | `feat(users): add substitution periods` | `8e13b42` | 2026-12-27 | готово |
| E19-C4 | `feat(assignment-manage): give and accept work` | `0a3c262` | 2026-12-27 | готово |
| E19-C5 | `feat(profile-edit): set a substitute` | `2a784a9` | 2026-12-27 | готово |
| E20-C1 | `docs: describe correspondence` | `816600c` | 2026-12-27 | готово |
| E20-C2 | `feat(correspondence): register letters` | `b33be2c` | 2026-12-27 | готово |
| E20-C3 | `feat(correspondence): turn resolutions into work` | `5648b9b` | 2026-12-27 | готово |
| E20-C4 | `feat(correspondence): approve outgoing letters` | `3ef81d7` | 2026-12-27 | готово |
| E20-C5 | `feat(letter-register): add letter register` | `130d8b4` | 2026-12-27 | готово |
| E20-C6 | `feat(letter-process): register and resolve letters` | `9a666a1` | 2026-12-27 | готово |
| E20-C7 | `feat(correspondence): draft replies from templates` | `145e7dc` | 2026-12-27 | готово |
| E20-C8 | `feat(correspondence): report on execution` | `44821f1` | 2026-12-27 | готово |
| E21-C1 | `docs: describe counterparties and links` | `8c712da` | 2026-12-27 | готово |
| E21-C2 | `feat(counterparties): collect company links` | `69ea496` | 2026-12-27 | готово |
| E21-C3 | `feat(company-links): show links between companies` | `be5a175` | 2026-12-27 | готово |
| E21-C4 | `feat(board-vote): warn about conflicts of interest` | `19c8d4e` | 2026-12-27 | готово |
| E22-C1 | `docs: describe account and data protection` | `f4d3a2c` | 2026-12-27 | готово |
| E22-C2 | `feat(auth): add one time codes` | `1214f4b` | 2026-12-27 | готово |
| E22-C3 | `feat(auth): require a second step by role` | `42c80c0` | 2026-12-27 | готово |
| E22-C4 | `feat(auth): ask for a one time code` | `ae907e4` | 2026-12-27 | готово |
| E22-C5 | `feat(documents): scan uploaded files` | `130cbd6` | 2026-12-27 | готово |
| E22-C6 | `feat(document-review): show file scan status` | `43f6731` | 2026-12-27 | готово |
| E22-C7 | `feat(core): add backup and restore commands` | `a758647` | 2026-12-27 | готово |
| E22-C8 | `feat(admin): issue read only api keys` | `dfeaf0f` | 2026-12-27 | готово |
| E22-C9 | `feat(api-key-manage): issue and revoke keys` | `c1597e3` | 2026-12-27 | готово |
| E23-C1 | `docs: describe questions about a project` | `1f1d045` | 2026-12-27 | готово |
| E23-C2 | `feat(ai): select relevant document pages` | `0ccd235` | 2026-12-27 | готово |
| E23-C3 | `feat(ai): answer questions about a project` | `728ba90` | 2026-12-27 | готово |
| E23-C4 | `feat(project-question): ask about the documents` | `3f35a0f` | 2026-12-27 | готово |
| E24-C1 | `docs: describe the assistant knowledge base` | `718e644` | 2026-12-27 | готово |
| E24-C2 | `feat(assistant): answer from knowledge articles` | `a8ecf8f` | 2026-12-27 | готово |
| E24-C3 | `feat(assistant): log questions without answers` | `44214a3` | 2026-12-27 | готово |
| E24-C4 | `feat(assistant-chat): show sources and feedback` | `4522181` | 2026-12-27 | готово |
| E24-C5 | `feat(admin-knowledge): edit assistant articles` | `51abf72` | 2026-12-27 | готово |
| E25-C1 | `docs: describe meeting notes` | `5f0cc19` | 2026-12-27 | готово |
| E25-C2 | `feat(ai): extract decisions from meeting notes` | `f09b973` | 2026-12-27 | готово |
| E25-C3 | `feat(contact-log): fill the log from notes` | `990b8d5` | 2026-12-27 | готово |
| E26-C1 | `docs: describe bank statement checks` | `d4287ed` | 2026-12-27 | готово |
| E26-C2 | `feat(ai): read bank statements` | `cee3501` | 2026-12-27 | готово |
| E26-C3 | `feat(ai-analysis-panel): show account turnover` | `5f731c0` | 2026-12-27 | готово |
| E26-C4 | `feat(seed): add synthetic bank statements` | `d5249df` | 2026-12-27 | готово |
| E27-C1 | `docs: describe external system ports` | `7748ee5` | 2026-12-27 | готово |
| E27-C2 | `feat(integrations): add external system ports` | `d65bbcf` | 2026-12-27 | готово |
| E27-C3 | `feat(integrations): add simulated responses` | `f1f9c50` | 2026-12-27 | готово |
| E27-C4 | `feat(application-card): show registry check` | `9528f6e` | 2026-12-27 | готово |
| E27-C5 | `feat(admin-integrations): show system status` | `e8f6c40` | 2026-12-27 | готово |
| E28-C1 | `docs: describe partner accreditation` | `ad4d618` | 2026-12-27 | готово |
| E28-C2 | `feat(partners): accredit consultants` | `71400ea` | 2026-12-27 | готово |
| E28-C3 | `feat(partner-list): show accredited partners` | `114b328` | 2026-12-27 | готово |
| E28-C4 | `feat(partner-manage): review partner requests` | `e3a07fb` | 2026-12-27 | готово |
| E29-C1 | `docs: record owner redesign requests` | `e4234aa` | 2026-12-28 | готово |
| E29-C2 | `feat(ui): add panels, sliding tabs and record header` | `fc1e3f9` | 2026-12-28 | готово |
| E29-C3 | `feat(partner-list): redesign cards and filters` | `e52a4b0` | 2026-12-28 | готово |
| E29-C4 | `feat(my-tasks): show tasks as sector cards` | `2168984` | 2026-12-28 | готово |
| E29-C5 | `feat(applications): redesign board, list and header` | `01772b4` | 2026-12-28 | готово |
| E29-C6 | `feat(analyst-application): redesign application tabs` | `6f2df3c` | 2026-12-28 | готово |
| E29-C7 | `feat(portfolio): redesign portfolio and project` | `bf0c028` | 2026-12-28 | готово |
| E29-C8 | `feat(staff-work): redesign daily work pages` | `87f6b05` | 2026-12-28 | готово |
| E29-C9 | `docs: record second round of redesign notes` | `ef04e91` | 2026-12-28 | готово |
| E29-C10 | `feat(applications): return stage start for progress` | `1a841d3` | 2026-12-28 | готово |
| E29-C11 | `feat(ui): replace pills and photos with progress` | `c0004e8` | 2026-12-28 | готово |
| E29-C12 | `feat(partner-list): rework card and steps` | `fd39102` | 2026-12-28 | готово |
| E29-C13 | `feat(applications): use even cards without photos` | `984aed4` | 2026-12-28 | готово |
| E29-C14 | `feat(calendar): show an agenda and a deadline scale` | `f105619` | 2026-12-28 | готово |
| E29-C15 | `feat(staff-work): clean up panels and records` | `057a3e6` | 2026-12-28 | готово |
| E29-C16 | `docs: describe fixes and redesign for other roles` | `f012ef2` | 2026-12-28 | готово |
| E29-C17 | `fix(ui): keep the header while menus are open` | `ad1801e` | 2026-12-28 | готово |
| E29-C18 | `feat(auth): end the session after an idle hour` | `5295efb` | 2026-12-28 | готово |
| E29-C19 | `feat(ui): use one outlined progress line` | `533865b` | 2026-12-28 | готово |
| E29-C20 | `fix(ui): tighten numerals and balance card rows` | `407e022` | 2026-12-28 | готово |
| E29-C21 | `feat(forms): validate dates and times while typing` | `eecb2b9` | 2026-12-28 | готово |
| E29-C22 | `feat(messages): send on enter and restyle toasts` | `d134330` | 2026-12-28 | готово |
| E29-C23 | `feat(ui): redraw state signs` | `6d4ea9a` | 2026-12-28 | готово |
| E29-C24 | `docs: describe redesign for other roles` | `3d7e855` | 2026-12-28 | готово |
| E29-C39 | `fix(cabinet-layout): keep section active on inner pages` | `52f4b51` | 2026-12-28 | готово |
| E29-C40 | `feat(ui): add raised slabs and a stepper` | `73bf355` | 2026-12-28 | готово |
| E29-C25 | `feat(applicant-overview): show applications as cards` | `2492c32` | 2026-12-28 | готово |
| E29-C26 | `feat(applicant-application): group documents by need` | `d4782d8` | 2026-12-28 | готово |
| E29-C27 | `feat(applicant-project): rework project page` | `6843d08` | 2026-12-28 | готово |
| E29-C28 | `feat(application-edit): rework form sections` | `7e9157a` | 2026-12-28 | готово |
| E29-C29 | `feat(board-queue): show decisions as cards` | `557b6f4` | 2026-12-28 | готово |
| E29-C30 | `feat(board-application): rework voting page` | `fd45813` | 2026-12-28 | готово |
| E29-C31 | `feat(management-overview): lead with key figures` | `6a749a0` | 2026-12-28 | готово |
| E29-C32 | `feat(contracts): show approvals as cards` | `6091d02` | 2026-12-28 | готово |
| E29-C41 | `feat(staff-assignments): rework assignment sheet` | `b62be21` | 2026-12-28 | готово |
| E29-C42 | `feat(letter-card): rework letter page` | `bdd31d6` | 2026-12-28 | готово |
| E29-C43 | `feat(portfolio-dashboard): rework portfolio page` | `3a8ce35` | 2026-12-28 | готово |
| E29-C44 | `feat(ui): raise document files and rework side panels` | `c97dc41` | 2026-12-28 | готово |
| E29-C33 | `feat(expert-cabinet): rework queue and application` | `3ab2bc5` | 2026-12-28 | готово |
| E29-C34 | `feat(admin-users): rework people and partners` | `808c33e` | 2026-12-28 | готово |
| E29-C35 | `feat(admin-settings): rework references and profile` | `216db36` | 2026-12-28 | готово |
| E29-C36 | `feat(admin-ai): rework providers and integrations` | `83ea1d0` | 2026-12-28 | готово |
| E29-C37 | `feat(admin-audit): group log and mail by day` | `6187874` | 2026-12-28 | готово |
| E29-C45 | `feat(demo): name demo staff after their roles` | `77cbcda` | 2026-12-28 | готово |
| E29-C46 | `feat(questions): ask a person on the page` | `301f9ee` | 2026-12-29 | готово |
| E29-C47 | `feat(auth): rework broken link screens` | `17c70bd` | 2026-12-29 | готово |

## 5. Коммиты вне таблиц планов

Исправления, найденные при проверке, и документы, которые не стоят отдельной строкой в таблицах планов. Новые сверху.

| Коммит | Дата | Сообщение |
|---|---|---|
| `133d9c6` | 2026-12-28 | `docs: refresh cabinet screenshots` |
| `73f78b4` | 2026-12-28 | `docs: refresh cabinet screenshots` |
| `552a92e` | 2026-12-28 | `docs: refresh cabinet screenshots` |
| `936f069` | 2026-12-28 | `docs: refresh cabinet screenshots` |
| `3fc70b6` | 2026-12-27 | `fix(app-header): keep the row within tablet width` |
| `167ffcc` | 2026-12-27 | `docs: add new blocks to the demo scenario` |
| `d278be9` | 2026-12-27 | `feat(seed): add demo links and partners` |
| `89997b9` | 2026-12-27 | `fix(admin-audit): name company link actions` |
| `bb6a1c2` | 2026-12-27 | `docs: add internal work to the demo scenario` |
| `56b590e` | 2026-12-27 | `fix(letter-register): shorten the menu name` |
| `08ae260` | 2026-12-27 | `fix(board-application): keep grounds within phone width` |
| `dadaec8` | 2026-12-27 | `fix(forms): clear fixed errors and keep focus between steps` |
| `3fcc74f` | 2026-12-27 | `fix(ai): answer from articles without a provider` |
| `8db87c8` | 2026-12-27 | `docs: describe sign in codes, backups and new ai tools` |
| `758cda4` | 2026-12-26 | `docs: refresh the readme and screenshots` |
| `a825006` | 2026-12-26 | `fix(application-card): show readable form values` |
| `0acbecb` | 2026-12-26 | `fix(contracts): name the fund in contracts and letters` |
| `0a444db` | 2026-12-26 | `test: copy one migrated database` |
| `3e0ad3d` | 2026-12-26 | `fix(ui): show keyboard focus on buttons and tabs` |
| `95b8f17` | 2026-12-26 | `docs: refresh the readme and screenshots` |
| `aed6fd7` | 2026-12-26 | `test(e2e): cover the calendar and the dossier` |
| `5750444` | 2026-12-26 | `fix(calendar): refuse far dates and shade weekends` |
| `bdb600b` | 2026-12-26 | `fix(reports): fit the dossier inventory to the page` |
| `5e7026a` | 2026-12-26 | `docs: plan the final stretch and owner redesign` |
| `8ee6ab4` | 2026-12-25 | `fix(proxy): keep visitor addresses for rate limits` |
| `9c1eb44` | 2026-12-25 | `fix(ai): name the main risk in the conclusion draft` |
| `946a8b2` | 2026-12-16 | `fix(frontend): refresh a submitted application until it is checked` |
| `b9eb026` | 2026-12-16 | `fix(seed): give each demo project its own description` |
| `27adbba` | 2026-12-16 | `fix(frontend): sort sectors by name in precheck and fund profile` |
| `c3230e1` | 2026-12-16 | `fix(rules): keep country codes out of the R-001 explanation` |
| `166b076` | 2026-12-16 | `fix(reports): format the company registration date` |
| `dd16241` | 2026-12-16 | `fix(risk-score-panel): label every feature and localize axis numbers` |
| `85bfca1` | 2026-12-16 | `docs: record final pass fixes and setup order` |
| `253f581` | 2026-12-16 | `docs: update progress` |
| `c638702` | 2026-12-16 | `docs: record accessibility checks and kyrgyz formats` |
| `3956efd` | 2026-12-15 | `docs: update progress` |
| `5d5df81` | 2026-12-15 | `docs: record live ai fixes and the e2e scenario` |
| `afd2e9f` | 2026-12-15 | `docs: update progress` |
| `69cbb8c` | 2026-12-15 | `docs: record password reset flow and profile page` |
| `3db5110` | 2026-12-15 | `docs: update progress` |
| `3cb3d2b` | 2026-12-15 | `docs: record assistant upgrade, file attachments and input rules` |
| `f57ff0b` | 2026-12-15 | `docs: update progress` |
| `d794d75` | 2026-12-15 | `docs: record styled selects, map tips and error codes` |
| `db09110` | 2026-12-15 | `docs: update progress` |
| `6ca4955` | 2026-12-14 | `docs: record auth redesign, map and header fixes` |
| `aaea347` | 2026-12-14 | `docs: update progress` |
| `b0beb2b` | 2026-12-14 | `docs: record the site icon from the fund mark` |
| `4ec0349` | 2026-12-14 | `docs: update progress` |
| `e305873` | 2026-12-14 | `docs: record deal panel, sector photos and their licenses` |
| `ef184a1` | 2026-12-14 | `docs: update progress` |
| `7050009` | 2026-12-14 | `docs: record low vision dropdown and layout reflow` |
| `0565d70` | 2026-12-14 | `docs: update progress` |
| `a8a1075` | 2026-12-14 | `docs: record second redesign round decisions` |
| `efe3c0c` | 2026-12-14 | `docs: update progress` |
| `f40c528` | 2026-12-14 | `docs: add second redesign round and live ai fix to plan` |
| `74f8cb5` | 2026-12-14 | `docs: update progress` |
| `ee39462` | 2026-12-14 | `fix(a11y-toolbar): show selected options in every scheme` |
| `625b1fe` | 2026-12-14 | `fix(app-header): keep header links on one line` |
| `d68f3b0` | 2026-12-13 | `fix(portfolio-map): color markers with the theme accent` |
| `2af4ace` | 2026-12-13 | `docs: add progress tracking document` |
| `7514ed4` | 2026-12-13 | `docs: record redesign library and font decisions` |
| `7252f99` | 2026-12-13 | `docs: add dark theme and low vision mode to redesign spec` |
| `eef7736` | 2026-12-13 | `docs: add redesign design spec and plan` |
| `fae2c62` | 2026-12-13 | `fix(assistant-widget): keep the chat above the map` |
| `e5290a4` | 2026-12-13 | `fix(assistant): add stub refusal after the demo question` |
| `f0ee291` | 2026-12-13 | `test(applications): close the app in the daily job test` |
| `8bdb250` | 2026-12-12 | `fix(application-card): hide deadline after decision and name actor roles` |
| `f082bb1` | 2026-12-12 | `fix(applications): order status history by position` |
| `13bdf0b` | 2026-12-12 | `fix(auth): type the router mock in the login form test` |
| `76eccdc` | 2026-12-12 | `ci(repo): pin setup-uv to a full version tag` |
| `79dbdb0` | 2026-12-12 | `docs: let claude merge dev into prod on request` |
