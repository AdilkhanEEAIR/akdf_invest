import AxeBuilder from "@axe-core/playwright";
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { E2E } from "./environment";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TAB_LIMIT = 80;

export async function open(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: E2E.frontendUrl,
    locale: "ru-RU",
    timezoneId: "Asia/Bishkek",
    reducedMotion: "reduce",
  });
  return context.newPage();
}

export async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
}

async function transitionsDone(page: Page) {
  await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    const moving = () =>
      document
        .getAnimations()
        .some((item) => item instanceof CSSTransition && item.playState === "running");
    do {
      await frame();
      await frame();
    } while (moving());
  });
}

export async function expectAccessible(page: Page, screen: string) {
  await settle(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await transitionsDone(page);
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

export async function expectNoSideScroll(page: Page, screen: string) {
  await settle(page);
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect.soft(extra, `${screen} scrolls sideways`).toBeLessThanOrEqual(0);
}

export async function setLowVision(page: Page, size: "100" | "200", scheme: "default" | "bw") {
  await page.context().addCookies([
    {
      name: "a11y",
      value: encodeURIComponent(
        JSON.stringify({
          size,
          scheme,
          spacing: "normal",
          font: "sans",
          images: "show",
          motion: "off",
        }),
      ),
      url: E2E.frontendUrl,
    },
  ]);
}

async function isFocused(target: Locator): Promise<boolean> {
  return target.evaluate((element) => element === document.activeElement);
}

async function showsFocus(target: Locator): Promise<boolean> {
  return target.evaluate((element) => {
    const candidates: Element[] = [element];
    const needsOutline = element.matches("button, a");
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
      return outline || (!needsOutline && style.boxShadow !== "none");
    });
  });
}

export async function tabTo(page: Page, target: Locator, name: string) {
  for (let step = 0; step < TAB_LIMIT; step += 1) {
    await page.keyboard.press("Tab");
    if (await isFocused(target)) {
      expect.soft(await showsFocus(target), `${name} shows keyboard focus`).toBe(true);
      return;
    }
  }
  throw new Error(`Tab does not reach ${name}`);
}

export async function typeInto(page: Page, label: string, value: string) {
  await tabTo(page, page.getByLabel(label, { exact: true }), label);
  await page.keyboard.type(value);
}

export async function press(page: Page, target: Locator, name: string) {
  await tabTo(page, target, name);
  await page.keyboard.press("Enter");
}

async function selectedLabel(select: Locator): Promise<string> {
  return select.evaluate((element) =>
    element instanceof HTMLSelectElement ? (element.selectedOptions[0]?.label ?? "") : "",
  );
}

export async function choose(page: Page, label: string, option: string | null) {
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

export async function check(page: Page, target: Locator, name: string) {
  await tabTo(page, target, name);
  await page.keyboard.press(" ");
  await expect(target).toBeChecked();
}

export async function signInWithKeyboard(page: Page, email: string, password: string) {
  await page.goto("/ru/login");
  await settle(page);
  await typeInto(page, "Email", email);
  await typeInto(page, "Пароль", password);
  await press(page, page.getByRole("button", { name: "Войти", exact: true }), "Войти");
  await expect(page).not.toHaveURL(/\/login/);
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/ru/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
