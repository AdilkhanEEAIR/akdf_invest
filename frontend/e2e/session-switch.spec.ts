import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./environment";

const run = Date.now().toString().slice(-8);
const applicant = {
  name: "Смена Ролей",
  company: "ОсОО «Смена Ролей»",
  email: `switch.${run}@example.test`,
  password: "e2e-switch-password",
  inn: `980000${run}`,
};

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

function userMenu(page: Page, name: string, caption: string) {
  return page.getByRole("banner").getByRole("button", { name: `${name} ${caption}` });
}

async function expectSignedOut(page: Page) {
  await expect(page).toHaveURL(/\/ru\/login$/);
  const notice = page.getByRole("status").filter({ hasText: "Вы вышли из кабинета" });
  await expect(notice).toBeVisible();
  await expect(notice).toBeInViewport({ ratio: 1 });
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Войти" })).toBeVisible();
  await expect(header.getByRole("menuitem", { name: "Выйти" })).toHaveCount(0);
}

test("the header follows sign-out and a sign-in under another role", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: E2E.frontendUrl, locale: "ru-RU" });
  const page = await context.newPage();

  await test.step("the analyst signs in and out from the user menu", async () => {
    await signIn(page, E2E.analystEmail, E2E.staffPassword);
    const menu = userMenu(page, "E2E analyst", "Аналитик");
    await expect(menu).toBeVisible();
    await page.goto("/ru");
    await page.mouse.wheel(0, 900);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
    await menu.click();
    await expect(page.getByRole("banner")).toBeInViewport({ ratio: 1 });
    await page.getByRole("menuitem", { name: "Выйти" }).click();
    await expectSignedOut(page);
    await expect(page.getByText("E2E analyst")).toHaveCount(0);
  });

  await test.step("a new applicant sees only their own cabinet", async () => {
    await page.goto("/ru/register");
    await page.getByLabel("ФИО").fill(applicant.name);
    await page.getByLabel("Email", { exact: true }).fill(applicant.email);
    await page.getByLabel("Пароль, не короче 10 символов").fill(applicant.password);
    await page.getByLabel("Организационно-правовая форма").selectOption("llc");
    await page.getByLabel("Регион регистрации").selectOption({ index: 1 });
    await page.getByLabel("Полное наименование").fill(applicant.company);
    await page.getByLabel("ИНН").fill(applicant.inn);
    await page.getByLabel("Дата регистрации").fill("2020-05-20");
    await page.getByLabel("Юридический адрес").fill("Бишкек, ул. Тестовая, 2");
    await page.getByLabel("Руководитель").fill(applicant.name);
    await page.getByLabel("Телефон").fill("+996555000222");
    await page.getByLabel("Email компании").fill(`office.${run}@example.test`);
    await page.getByLabel("Число сотрудников").fill("12");
    await page.getByRole("button", { name: "Зарегистрироваться" }).click();
    await expect(page).toHaveURL(/\/ru\/applicant$/);

    await expect(userMenu(page, applicant.name, `Заявитель · ${applicant.company}`)).toBeVisible();
    await expect(page.getByText("Заявок пока нет")).toBeVisible();
    await expect(page.getByText("E2E analyst")).toHaveCount(0);

    const own = await page.request.get("/api/v1/applications");
    expect(own.ok()).toBe(true);
    expect(((await own.json()) as { total: number }).total).toBe(0);
  });

  await test.step("the applicant signs out from the phone menu", async () => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole("button", { name: "Открыть меню" }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer.getByText(applicant.name, { exact: true })).toBeVisible();
    await drawer.getByRole("button", { name: "Выйти" }).click();
    await expect(drawer).toBeHidden();
    await expectSignedOut(page);
  });

  await test.step("a board member signs in without a reload", async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, E2E.boardEmail, E2E.staffPassword);
    await expect(userMenu(page, "E2E board", "Член правления")).toBeVisible();
    await expect(page.getByText(applicant.name)).toHaveCount(0);
  });

  await context.close();
});
