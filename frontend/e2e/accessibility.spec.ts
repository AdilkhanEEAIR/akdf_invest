import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { E2E } from "./environment";
import { textPdf } from "./pdf";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TAB_LIMIT = 80;
const run = Date.now().toString().slice(-8);
const applicant = {
  email: `a11y.${run}@example.test`,
  password: "e2e-applicant-password",
  inn: `880000${run}`,
};
const projectTitle = `Теплица ${run}`;

async function open(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: E2E.frontendUrl,
    locale: "ru-RU",
    timezoneId: "Asia/Bishkek",
    reducedMotion: "reduce",
  });
  return context.newPage();
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

async function expectAccessible(page: Page, screen: string) {
  await settle(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    const findings = result.violations.map(
      (violation) =>
        `${violation.id}: ${violation.help} | ${violation.nodes
          .map((node) => node.target.join(" "))
          .join(" ; ")}`,
    );
    expect.soft(findings, `${screen}, ${colorScheme}`).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: "light" });
}

async function isFocused(target: Locator): Promise<boolean> {
  return target.evaluate((element) => element === document.activeElement);
}

async function showsFocus(target: Locator): Promise<boolean> {
  return target.evaluate((element) => {
    const candidates: Element[] = [element];
    const box = element.getBoundingClientRect();
    if (box.width <= 1 || box.height <= 1) {
      if (element.parentElement) {
        candidates.push(element.parentElement);
      }
      if (element.nextElementSibling) {
        candidates.push(element.nextElementSibling);
      }
      if (element instanceof HTMLInputElement) {
        candidates.push(...Array.from(element.labels ?? []));
      }
    }
    return candidates.some((candidate) => {
      const style = getComputedStyle(candidate);
      const outline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
      return outline || style.boxShadow !== "none";
    });
  });
}

async function tabTo(page: Page, target: Locator, name: string) {
  for (let step = 0; step < TAB_LIMIT; step += 1) {
    await page.keyboard.press("Tab");
    if (await isFocused(target)) {
      expect.soft(await showsFocus(target), `${name} shows keyboard focus`).toBe(true);
      return;
    }
  }
  throw new Error(`Tab does not reach ${name}`);
}

async function typeInto(page: Page, label: string, value: string) {
  await tabTo(page, page.getByLabel(label, { exact: true }), label);
  await page.keyboard.type(value);
}

async function press(page: Page, target: Locator, name: string) {
  await tabTo(page, target, name);
  await page.keyboard.press("Enter");
}

async function selectedLabel(select: Locator): Promise<string> {
  return select.evaluate((element) =>
    element instanceof HTMLSelectElement ? (element.selectedOptions[0]?.label ?? "") : "",
  );
}

async function choose(page: Page, label: string, option: string | null) {
  const select = page.getByLabel(label, { exact: true });
  await tabTo(page, select, label);
  const wanted = option ?? ((await select.locator("option").nth(1).textContent()) ?? "").trim();
  await page.keyboard.press(" ");
  for (let step = 0; step < TAB_LIMIT; step += 1) {
    if ((await selectedLabel(select)) === wanted) {
      await page.keyboard.press("Enter");
      await expect(select).toBeFocused();
      return;
    }
    await page.keyboard.press("ArrowDown");
  }
  throw new Error(`${label} has no option ${wanted}`);
}

async function check(page: Page, target: Locator, name: string) {
  await tabTo(page, target, name);
  await page.keyboard.press(" ");
  await expect(target).toBeChecked();
}

async function signInWithKeyboard(page: Page, email: string, password: string) {
  await page.goto("/ru/login");
  await settle(page);
  await typeInto(page, "Email", email);
  await typeInto(page, "Пароль", password);
  await press(page, page.getByRole("button", { name: "Войти", exact: true }), "Войти");
  await expect(page).not.toHaveURL(/\/login/);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

async function upload(page: Page, kind: string, file: string) {
  const input = page.getByLabel(`Выбрать файл: ${kind}`);
  await tabTo(page, input, kind);
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press(" ");
  await (
    await chooser
  ).setFiles({
    name: file,
    mimeType: "application/pdf",
    buffer: textPdf([`Greenhouse ${run}. Total cost 800000 USD, requested 300000 USD.`]),
  });
  await expect(page.getByText(file)).toBeVisible();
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
    await upload(page, "Бизнес-план", "plan.pdf");
    await upload(page, "Финансовая модель", "model.pdf");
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
  });

  await test.step("analyst screens meet WCAG 2.2 AA", async () => {
    const page = await open(browser);
    await signIn(page, E2E.analystEmail, E2E.staffPassword);
    await page.goto("/ru/analyst/applications");
    await expectAccessible(page, "analyst applications");
    await page.goto("/ru/analyst/pipeline");
    await expectAccessible(page, "pipeline board");

    await page.goto(`/ru/analyst${applicationPath}`);
    await expect(page.getByRole("heading", { name: projectTitle })).toBeVisible();
    await expect(page.getByText("На рассмотрении").first()).toBeVisible({ timeout: 60_000 });
    await expectAccessible(page, "analyst card");
    await page.goto(`/ru/analyst${applicationPath}?tab=documents`);
    await page.getByRole("button", { name: "Вернуть «Бизнес-план» с замечанием" }).click();
    await page.getByLabel("Замечание для заявителя").fill("Нет раздела о рынке");
    await expectAccessible(page, "analyst documents");
    await page.getByRole("button", { name: "Принять «Бизнес-план»" }).click();
    await expect(page.getByText("Документ принят").first()).toBeVisible();
    await expect(page.getByText("Принято 1 из 5 обязательных")).toBeVisible();
    for (const [index, name] of [
      "Финансовая модель",
      "Отчётность за 2 года и последний квартал",
      "Свидетельство о регистрации",
      "Устав",
    ].entries()) {
      await page.getByRole("button", { name: `Принять «${name}»` }).click();
      await expect(page.getByText(`Принято ${String(index + 2)} из 5 обязательных`)).toBeVisible();
    }
    await page.goto(`/ru/analyst${applicationPath}`);
    await page.getByRole("button", { name: "Взять в работу" }).click();
    await page.getByLabel("Рекомендация").selectOption("approve");
    await page.getByLabel("Вывод").fill("Проект соответствует правилам фонда, сбыт подтверждён.");
    await page.getByLabel("Сильные стороны").fill("Собственный участок, понятный сбыт.");
    await page.getByLabel("Риски").fill("Цены на энергию.");
    await page.getByRole("button", { name: "Сохранить заключение" }).click();
    await expect(page.getByText("Заключение сохранено").first()).toBeVisible();
    await expectAccessible(page, "analyst card with conclusion");
    const path = page.getByRole("region", { name: "Путь заявки" });
    await path
      .getByRole("button", { name: "Вернуть на прошлый этап" })
      .waitFor({ state: "detached" });
    await path.getByRole("button", { name: "Перевести дальше" }).click();
    const move = page.getByRole("alertdialog", { name: /^Перевести заявку на этап/ });
    await expect(move.getByRole("button", { name: "Отмена" })).toBeFocused();
    await expectAccessible(page, "advance stage confirmation");
    await move.getByRole("button", { name: "Перевести" }).click();
    await expect(path.locator("[aria-current=step]")).toContainText("Концепция");
    await path.getByRole("button", { name: "Вернуть на прошлый этап" }).click();
    const back = page.getByRole("alertdialog", { name: /^Вернуть заявку на этап/ });
    await back.getByLabel("Причина возврата").fill("Нужен договор аренды участка");
    await expectAccessible(page, "return stage confirmation");
    await back.getByRole("button", { name: "Отмена" }).click();
    await path.getByRole("button", { name: "Перевести дальше" }).click();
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
    await page.goto("/ru/results");
    await expectAccessible(page, "results with a project");
  });

  await test.step("admin screens meet WCAG 2.2 AA", async () => {
    const page = await open(browser);
    await signIn(page, E2E.adminEmail, E2E.staffPassword);
    for (const [path, screen] of [
      ["/ru/admin/users", "users"],
      ["/ru/admin/references", "references"],
      ["/ru/admin/fund-profile", "fund profile"],
      ["/ru/admin/ai", "ai"],
      ["/ru/admin/audit", "audit"],
      ["/ru/admin/overview", "admin overview"],
      ["/ru/admin/applications", "admin applications"],
    ] as const) {
      await page.goto(path);
      await expectAccessible(page, screen);
    }
  });
});
