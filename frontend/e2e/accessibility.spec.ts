import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { E2E } from "./environment";
import {
  check,
  choose,
  expectAccessible,
  expectNoSideScroll,
  open,
  press,
  setLowVision,
  settle,
  signIn,
  signInWithKeyboard,
  tabTo,
  typeInto,
} from "./helpers";
import { textPdf } from "./pdf";

const run = Date.now().toString().slice(-8);
const applicant = {
  email: `a11y.${run}@example.test`,
  password: "e2e-applicant-password",
  inn: `880000${run}`,
};
const projectTitle = `Теплица ${run}`;

async function upload(page: Page, kind: string, file: string, sample = false) {
  const input = page.getByLabel(`Выбрать файл: ${kind}`);
  await tabTo(page, input, kind);
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press(" ");
  await (
    await chooser
  ).setFiles(
    sample
      ? `${E2E.samples}/${file}`
      : {
          name: file,
          mimeType: "application/pdf",
          buffer: textPdf([`Greenhouse ${run}. Total cost 800000 USD, requested 300000 USD.`]),
        },
  );
  await expect(page.getByText(file)).toBeVisible();
}

async function expectPhoneFit(page: Page, paths: readonly string[]) {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of paths) {
    await page.goto(`/ru${path}`);
    await expectNoSideScroll(page, path);
  }
  await setLowVision(page, "200", "default");
  for (const path of paths) {
    await page.goto(`/ru${path}`);
    await expectNoSideScroll(page, `${path}, large font`);
  }
}

test("key screens meet WCAG 2.2 AA and work from the keyboard", async ({ browser }) => {
  test.setTimeout(900_000);
  let applicationPath = "";

  await test.step("public screens meet WCAG 2.2 AA", async () => {
    const page = await open(browser);
    for (const [path, screen] of [
      ["/ru", "home"],
      ["/ru/results", "results"],
      ["/ru/precheck", "precheck"],
      ["/ru/login", "login"],
      ["/ru/register", "register"],
      ["/ru/password/forgot", "password forgot"],
      ["/ru/password/reset?token=missing", "password reset"],
      ["/ru/no-such-page", "not found"],
    ] as const) {
      await page.goto(path);
      await expectAccessible(page, screen);
    }

    await page.goto("/ru");
    await settle(page);
    await page.getByRole("button", { name: "Задать вопрос" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectAccessible(page, "assistant chat");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Настройки для слабовидящих" }).click();
    await expectAccessible(page, "low vision menu");
    await page.keyboard.press("Escape");

    await page.goto("/en");
    await expectAccessible(page, "home in english");
    await page.goto("/ky");
    await expectAccessible(page, "home in kyrgyz");
  });

  await test.step("the applicant signs in and fills the wizard with the keyboard only", async () => {
    const page = await open(browser);

    await page.goto("/ru/register");
    await page.getByLabel("ФИО").fill("Заявитель Доступности");
    await page.getByLabel("Email", { exact: true }).fill(applicant.email);
    await page.getByLabel("Пароль, не короче 10 символов").fill(applicant.password);
    await page.getByLabel("Организационно-правовая форма").selectOption("llc");
    await page.getByLabel("Регион регистрации").selectOption({ index: 1 });
    await page.getByLabel("Полное наименование").fill("ОсОО «Тест Теплица»");
    await page.getByLabel("ИНН").fill(applicant.inn);
    await page.getByLabel("Дата регистрации").fill("2018-05-20");
    await page.getByLabel("Юридический адрес").fill("Ош, ул. Тестовая, 2");
    await page.getByLabel("Руководитель").fill("Заявитель Доступности");
    await page.getByLabel("Телефон").fill("+996555000222");
    await page.getByLabel("Email компании").fill("office.a11y@example.test");
    await page.getByLabel("Число сотрудников").fill("12");
    await page.getByRole("button", { name: "Зарегистрироваться" }).click();
    await expect(page).toHaveURL(/\/ru\/applicant$/);
    await page.context().clearCookies();

    await signInWithKeyboard(page, applicant.email, applicant.password);
    await expect(page).toHaveURL(/\/ru\/applicant$/);
    await expectAccessible(page, "applicant overview");

    await press(page, page.getByRole("button", { name: "Новая заявка" }).first(), "Новая заявка");
    await expect(page).toHaveURL(/\/applicant\/applications\/[\w-]+\/edit/);
    await press(page, page.getByRole("button", { name: "Добавить учредителя" }), "add founder");
    await page.getByLabel("ФИО или название, учредитель 1").fill("Заявитель Доступности");
    await page.getByLabel("Доля 1, %").fill("100");
    await expectAccessible(page, "wizard company step");
    await press(page, page.getByRole("button", { name: "Сохранить и продолжить" }), "next");

    await expect(page.getByLabel("Название проекта", { exact: true })).toBeVisible();
    await expectAccessible(page, "wizard project step");
    await typeInto(page, "Название проекта", projectTitle);
    await choose(page, "Отрасль", "Садоводство");
    await choose(page, "Регион реализации", null);
    await typeInto(
      page,
      "Описание проекта",
      "Теплица для выращивания овощей круглый год. Продукцию продаём сетям в Оше и Бишкеке, " +
        "сырьё и семена покупаем у местных поставщиков, участок в собственности компании. " +
        "Отопление от собственной котельной, полив капельный, сбыт закреплён договорами.",
    );
    await typeInto(
      page,
      "Цели и ожидаемый результат",
      "Двадцать рабочих мест, выручка семьсот тысяч долларов и выход на экспорт.",
    );
    await typeInto(page, "Новые рабочие места", "20");
    const start = new Date(Date.now() + 40 * 24 * 3600 * 1000);
    const startField = page.getByLabel("Плановая дата начала", { exact: true });
    await tabTo(page, startField, "Плановая дата начала");
    const day = String(start.getDate()).padStart(2, "0");
    const month = String(start.getMonth() + 1).padStart(2, "0");
    const year = String(start.getFullYear());
    await page.keyboard.type(`${day}${month}${year}`);
    await expect(startField).toHaveValue(`${year}-${month}-${day}`);
    await typeInto(page, "Срок реализации, месяцев", "10");
    for (const group of await page.getByRole("radiogroup").all()) {
      await check(page, group.getByLabel("Нет"), "Нет");
    }
    await press(page, page.getByRole("button", { name: "Сохранить и продолжить" }), "next");

    await expect(page.getByLabel("Форма финансирования", { exact: true })).toBeVisible();
    await expectAccessible(page, "wizard financing step");
    await choose(page, "Форма финансирования", "Участие в капитале");
    await typeInto(page, "Общая стоимость проекта, USD", "800000");
    await typeInto(page, "Запрашиваемая сумма, USD", "300000");
    await typeInto(page, "Собственный вклад, USD", "450000");
    await typeInto(page, "Другие источники, USD", "50000");
    await typeInto(page, "Срок инвестиции, месяцев", "60");
    await typeInto(page, "Выручка за последний год, USD", "200000");
    await typeInto(page, "Плановая годовая выручка, USD", "700000");
    await typeInto(page, "Плановая годовая чистая прибыль, USD", "120000");
    await typeInto(page, "Срок окупаемости, месяцев", "50");
    await choose(page, "Способ выхода фонда", "Выкуп доли учредителями");
    await press(page, page.getByRole("button", { name: "Сохранить и продолжить" }), "next");

    await expect(page.getByLabel("Выбрать файл: Бизнес-план")).toBeAttached();
    await upload(page, "Бизнес-план", "entertainment-centre.pdf", true);
    await upload(page, "Финансовая модель", "financial-model-with-errors.xlsx", true);
    for (const name of [
      "Отчётность за 2 года и последний квартал",
      "Свидетельство о регистрации",
      "Устав",
    ]) {
      await page.getByLabel(`Выбрать файл: ${name}`).setInputFiles({
        name: `${name}.pdf`,
        mimeType: "application/pdf",
        buffer: textPdf([`Greenhouse ${run}. Committee document.`]),
      });
      await expect(page.getByText(`${name}.pdf`)).toBeVisible();
    }
    await expectAccessible(page, "wizard documents step");
    await press(page, page.getByRole("button", { name: "Продолжить" }), "next");

    const confirm = page.getByLabel(/Подтверждаю достоверность данных/);
    await expect(confirm).toBeVisible();
    await expectAccessible(page, "wizard review step");
    await check(page, confirm, "confirm");
    await press(page, page.getByRole("button", { name: "Отправить заявку" }), "submit");
    await expect(page.getByText(/Заявка APP-\d+ подана/)).toBeVisible();
    await expectAccessible(page, "submitted");
    await press(page, page.getByRole("link", { name: "Открыть карточку" }), "card");
    await expect(page).toHaveURL(/\/applicant\/applications\/[\w-]+$/);
    applicationPath = new URL(page.url()).pathname.replace("/ru/applicant", "");
    await expect(page.getByRole("heading", { name: projectTitle })).toBeVisible();
    await expectAccessible(page, "applicant card");

    await page.goto("/ru/applicant/company");
    await expectAccessible(page, "company");
    await page.goto("/ru/profile");
    await expectAccessible(page, "profile");
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/ru/precheck");
    await expectNoSideScroll(page, "signed-in header");
    await expectPhoneFit(page, [
      "/applicant",
      "/applicant/company",
      `/applicant${applicationPath}`,
    ]);
  });

  await test.step("analyst screens meet WCAG 2.2 AA", async () => {
    const page = await open(browser);
    await signIn(page, E2E.analystEmail, E2E.staffPassword);
    await expect(page).toHaveURL(/\/analyst\/tasks$/);
    await expect(page.getByRole("link", { name: projectTitle, exact: true })).toBeVisible({
      timeout: 60_000,
    });
    await expectAccessible(page, "my tasks");
    await page.goto("/ru/analyst/applications");
    await expectAccessible(page, "analyst applications");
    await page.goto("/ru/analyst/pipeline");
    await expectAccessible(page, "pipeline board");

    await page.goto(`/ru/analyst${applicationPath}`);
    await expect(page.getByRole("heading", { name: projectTitle })).toBeVisible();
    await expect(page.getByText("На рассмотрении").first()).toBeVisible({ timeout: 60_000 });
    await expectAccessible(page, "analyst card");
    await setLowVision(page, "100", "bw");
    await page.reload();
    await expectAccessible(page, "analyst card, black on white");
    await page.context().clearCookies({ name: "a11y" });
    for (const tab of ["rules", "ai", "risk"]) {
      await page.goto(`/ru/analyst${applicationPath}?tab=${tab}`);
      await expectAccessible(page, `analyst card, ${tab}`);
    }
    await page.goto(`/ru/analyst${applicationPath}?tab=documents`);
    await page.getByRole("button", { name: "Вернуть «Бизнес-план» с замечанием" }).click();
    await page.getByLabel("Замечание для заявителя").fill("Нет раздела о рынке");
    await expectAccessible(page, "analyst documents");
    await press(page, page.getByRole("button", { name: "Принять «Бизнес-план»" }), "accept");
    await expect(page.getByText("Документ принят").first()).toBeVisible();
    await expect(page.getByText("Принято 1 из 5 обязательных")).toBeVisible();
    for (const [index, name] of [
      "Финансовая модель",
      "Отчётность за 2 года и последний квартал",
      "Свидетельство о регистрации",
      "Устав",
    ].entries()) {
      await press(page, page.getByRole("button", { name: `Принять «${name}»` }), "accept");
      await expect(page.getByText(`Принято ${String(index + 2)} из 5 обязательных`)).toBeVisible();
    }
    await page.goto(`/ru/analyst${applicationPath}?tab=ai`);
    await expect(page.getByRole("table", { name: "Откуда взяты числа" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Проверка файла" })).toBeVisible();
    await expect(page.getByRole("table", { name: "Разделы бизнес-плана" })).toBeVisible();
    await expectAccessible(page, "analyst model and plan checks");
    await page.goto(`/ru/analyst${applicationPath}`);
    await page.getByRole("button", { name: "Взять в работу" }).click();
    await expect(page.getByText("Назначена вам")).toBeVisible();
    await page.goto(`/ru/analyst${applicationPath}?tab=contacts`);
    await page.getByRole("button", { name: "Записать контакт" }).click();
    const contactForm = page.getByRole("dialog", { name: "Записать контакт" });
    await contactForm.getByRole("button", { name: "Заполнить из текста" }).click();
    await contactForm
      .getByLabel("Заметки или расшифровка")
      .fill(await readFile("../backend/demo/meeting_notes.txt", "utf8"));
    await expectAccessible(page, "meeting notes");
    await contactForm.getByRole("button", { name: "Разобрать" }).click();
    await expect(contactForm.getByText("Азамат Осмонов, до 15 января")).toBeVisible();
    await expectAccessible(page, "meeting notes review");
    await contactForm.getByRole("button", { name: "Перенести в запись" }).click();
    await expect(contactForm.getByLabel("Следующий шаг, необязательно")).toHaveValue(
      "Прислать разрешение на водопользование",
    );
    await contactForm.getByLabel("Вид контакта").selectOption("call");
    await contactForm.getByLabel("Кто участвовал").fill("Директор компании");
    await contactForm.getByLabel("О чём говорили").fill("Уточнили срок поставки линии");
    await contactForm.getByLabel("Следующий шаг, необязательно").fill("Получить договор поставки");
    await contactForm.getByLabel("Срок шага").fill("2099-01-13");
    await expectAccessible(page, "contact form");
    await contactForm.getByRole("button", { name: "Записать контакт" }).click();
    await expect(page.getByText("Звонок · Директор компании")).toBeVisible();
    await expectAccessible(page, "analyst contacts");
    await page.goto("/ru/analyst/tasks");
    await expect(page.getByText("Получить договор поставки")).toBeVisible();
    await page.goto("/ru/analyst/calendar");
    await expect(page.getByRole("grid")).toBeVisible();
    await expectAccessible(page, "calendar month");
    await page.goto("/ru/analyst/calendar?month=2099-01&view=scale");
    await expect(page.getByText(/^Следующий шаг, 13 янв/)).toBeVisible();
    await expectAccessible(page, "calendar scale");
    await page.getByRole("button", { name: "Лента" }).click();
    await expect(page.getByText(/Получить договор поставки/)).toBeVisible();
    await page.getByRole("button", { name: "Подписаться" }).click();
    await page.getByRole("button", { name: "Создать ссылку" }).click();
    const feedLink = page.getByRole("textbox", { name: "Ссылка на календарь" });
    await expect(feedLink).toBeVisible();
    await expectAccessible(page, "calendar subscription");
    const feed = await page.request.get(await feedLink.inputValue());
    expect(await feed.text()).toMatch(/SUMMARY:Срок этапа · APP-\d{6}/);
    await page.goto(`/ru/analyst${applicationPath}?tab=contacts`);
    await page.getByRole("button", { name: "Сделано: Получить договор поставки" }).click();
    await expect(page.getByText(/^сделано/)).toBeVisible();
    await page.goto(`/ru/analyst${applicationPath}`);
    await page.getByRole("button", { name: "Составить черновик" }).click();
    await expect(page.getByRole("region", { name: "Черновик ИИ" })).toBeVisible({
      timeout: 60_000,
    });
    await expectAccessible(page, "conclusion draft");
    await page.getByRole("button", { name: "Вставить в форму" }).click();
    await expect(page.getByText("Черновик вставлен.")).toBeVisible();
    await expect(page.getByLabel("Вывод")).toBeFocused();
    await page.getByLabel("Рекомендация").selectOption("approve");
    await page.getByLabel("Вывод").fill("Проект соответствует правилам фонда, сбыт подтверждён.");
    await page.getByLabel("Сильные стороны").fill("Собственный участок, понятный сбыт.");
    await page.getByLabel("Риски").fill("Цены на энергию.");
    await page.getByRole("button", { name: "Сохранить заключение" }).click();
    await expect(page.getByText("Заключение сохранено").first()).toBeVisible();
    await expectAccessible(page, "analyst card with conclusion");
    const path = page.getByRole("region", { name: "Путь заявки" });
    await page.getByRole("button", { name: "Ещё" }).click();
    await expect(page.getByRole("menuitem", { name: "Документы для комитета" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Вернуть на прошлый этап" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Перевести дальше" }).click();
    const move = page.getByRole("alertdialog", { name: /^Перевести заявку на этап/ });
    await expect(move.getByRole("button", { name: "Отмена" })).toBeFocused();
    await expectAccessible(page, "advance stage confirmation");
    await move.getByRole("button", { name: "Перевести" }).click();
    await expect(path.locator("[aria-current=step]")).toContainText("Концепция");
    await page.getByRole("button", { name: "Ещё" }).click();
    await page.getByRole("menuitem", { name: "Вернуть на прошлый этап" }).click();
    const back = page.getByRole("alertdialog", { name: /^Вернуть заявку на этап/ });
    await back.getByLabel("Причина возврата").fill("Нужен договор аренды участка");
    await expectAccessible(page, "return stage confirmation");
    await back.getByRole("button", { name: "Отмена" }).click();
    await page.getByRole("button", { name: "Перевести дальше" }).click();
    await page
      .getByRole("alertdialog", { name: "Перевести заявку на этап «Экспертиза»?" })
      .getByRole("button", { name: "Перевести" })
      .click();
    await expect(path.locator("[aria-current=step]")).toContainText("Экспертиза");
    await page.getByRole("button", { name: "Передать на комитет" }).click();
    const confirm = page.getByRole("alertdialog", { name: /на комитет\?$/ });
    await expect(confirm.getByRole("button", { name: "Отмена" })).toBeFocused();
    await expectAccessible(page, "send to committee confirmation");
    await confirm.getByRole("button", { name: "Передать" }).click();
    await expect(page.getByText("На комитете").first()).toBeVisible();

    await page.goto(`/ru/analyst${applicationPath}/compare`);
    await expectAccessible(page, "comparison");
    await page.goto(`/ru/analyst${applicationPath}/reports`);
    await expectAccessible(page, "reports");
  });

  await test.step("a board member decides with the keyboard only", async () => {
    const page = await open(browser);
    await signInWithKeyboard(page, E2E.boardEmail, E2E.staffPassword);
    await page.goto("/ru/board/queue");
    await expectAccessible(page, "decision queue");

    await page.goto(`/ru/board${applicationPath}`);
    await expect(page.getByRole("heading", { name: projectTitle })).toBeVisible();
    await expectAccessible(page, "decision screen");
    await check(page, page.getByLabel("Одобрить"), "Одобрить");
    await typeInto(page, "Одобренная сумма, USD", "300000");
    await typeInto(
      page,
      "Обоснование",
      "Проект отвечает приоритетам фонда, доля в пределах профиля.",
    );
    await press(page, page.getByRole("button", { name: "Принять решение" }), "decide");
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expectAccessible(page, "decision confirmation");
    await press(page, dialog.getByRole("button", { name: "Подтвердить" }), "confirm");
    await expect(page.getByText("Одобрена").first()).toBeVisible();
    await expectAccessible(page, "decided card");

    await page.goto("/ru/board/portfolio");
    await expectAccessible(page, "board portfolio");
    await page.goto("/ru/board/overview");
    await expectAccessible(page, "board overview");
    await page.getByRole("region", { name: "Решения" }).getByRole("link").first().click();
    await expect(page).toHaveURL(/\/board\/applications\?/);
    await expectAccessible(page, "board applications");
  });

  await test.step("the portfolio with the approved project meets WCAG 2.2 AA", async () => {
    const page = await open(browser);
    await signIn(page, E2E.analystEmail, E2E.staffPassword);
    await page.goto("/ru/analyst/portfolio");
    await expectAccessible(page, "analyst portfolio");
    await page.getByRole("link", { name: projectTitle }).first().click();
    await expect(page).toHaveURL(/\/analyst\/portfolio\/[\w-]+$/);
    await expectAccessible(page, "portfolio project");
    await page.getByRole("button", { name: "Внести данные" }).click();
    await expectAccessible(page, "portfolio data entry");
    await page.goto("/ru/results");
    await expectAccessible(page, "results with a project");
  });
});

test("the admin cabinet is accessible and staff cabinets fit a phone", async ({ browser }) => {
  await test.step("admin screens meet WCAG 2.2 AA", async () => {
    const page = await open(browser);
    await signIn(page, E2E.adminEmail, E2E.staffPassword);
    for (const [path, screen] of [
      ["/ru/admin/users", "users"],
      ["/ru/admin/references", "references"],
      ["/ru/admin/fund-profile", "fund profile"],
      ["/ru/admin/ai", "ai"],
      ["/ru/admin/knowledge", "knowledge base"],
      ["/ru/admin/audit", "audit"],
      ["/ru/admin/overview", "admin overview"],
      ["/ru/admin/applications", "admin applications"],
      ["/ru/profile", "admin profile"],
    ] as const) {
      await page.goto(path);
      await expectAccessible(page, screen);
    }
    for (const section of ["sectors", "rules", "route", "holidays", "voting", "access", "texts"]) {
      await page.goto(`/ru/admin/fund-profile?section=${section}`);
      await expectAccessible(page, `fund profile, ${section}`);
    }
    await page.goto("/ru/admin/references");
    await page
      .getByRole("button", { name: /^Изменить:/ })
      .first()
      .click();
    await expectAccessible(page, "reference panel");
    await page.goto("/ru/admin/audit");
    await page
      .getByRole("button", { name: /^Подробности:/ })
      .first()
      .click();
    await expectAccessible(page, "audit details");
  });

  await test.step("staff cabinets fit a phone at the usual and the largest font", async () => {
    for (const [email, paths] of [
      [
        E2E.analystEmail,
        [
          "/analyst/tasks",
          "/analyst/pipeline",
          "/analyst/applications",
          "/analyst/calendar",
          "/analyst/portfolio",
        ],
      ],
      [E2E.boardEmail, ["/board/queue", "/board/calendar", "/board/overview"]],
      [E2E.adminEmail, ["/admin/users", "/admin/fund-profile", "/admin/audit"]],
    ] as const) {
      const page = await open(browser);
      await signIn(page, email, E2E.staffPassword);
      await expectPhoneFit(page, paths);
      await page.context().close();
    }
  });
});
