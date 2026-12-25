import { expect, test } from "@playwright/test";
import { E2E } from "./environment";
import { expectAccessible, expectNoSideScroll, open, settle, signIn } from "./helpers";

const question = "Можно ли участвовать двум компаниям в одном проекте?";

test("a question from the chat reaches a person and the guest reads the answer", async ({
  browser,
}) => {
  const answer = `Да, если заявку подаёт одна компания. ${Date.now().toString()}`;
  const guest = await open(browser);
  const analyst = await open(browser);
  let link = "";

  await test.step("the guest passes the question to a person", async () => {
    await guest.goto("/ru");
    await guest.getByRole("button", { name: "Задать вопрос" }).click();
    const chat = guest.getByRole("dialog", { name: "Помощник фонда" });
    await chat.getByLabel("Вопрос помощнику").fill(question);
    await chat.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(chat.getByLabel("Вопрос сотруднику").getByRole("textbox")).toHaveValue(question);
    await expectAccessible(guest, "chat with a question for a person");
    await chat.getByRole("button", { name: "Отправить вопрос" }).click();
    link = await chat.getByLabel("Ссылка на ответ").inputValue();
    expect(link).toContain(`${E2E.frontendUrl}/ru/questions#`);
    await expectAccessible(guest, "chat with a link");
  });

  await test.step("the link shows that nobody has answered yet", async () => {
    await guest.goto(link);
    await expect(guest.getByText(question)).toBeVisible();
    await expect(guest.getByText("Пока не ответили. Загляните позже.")).toBeVisible();
    await expect(guest.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  await test.step("the analyst answers once", async () => {
    await signIn(analyst, E2E.analystEmail, E2E.staffPassword);
    await analyst.getByRole("link", { name: /^Вопросы/ }).click();
    const row = analyst.getByRole("listitem").filter({ hasText: question }).last();
    await row.getByRole("button", { name: "Ответить" }).click();
    await row.getByLabel("Ответ").fill(answer);
    await expectAccessible(analyst, "visitor questions");
    await analyst.setViewportSize({ width: 360, height: 740 });
    await expectNoSideScroll(analyst, "visitor questions");
    await row.getByRole("button", { name: "Отправить ответ" }).click();
    await analyst
      .getByRole("alertdialog")
      .getByRole("button", { name: "Отправить", exact: true })
      .click();
    await expect(analyst.getByText("Ответ отправлен")).toBeVisible();
    await analyst.getByRole("tab", { name: "Разобранные" }).click();
    await expect(analyst.getByText(answer)).toBeVisible();
  });

  await test.step("the guest reads the answer by the same link", async () => {
    await guest.reload();
    await expect(guest.getByText(answer)).toBeVisible();
    await expectAccessible(guest, "answer");
    await guest.setViewportSize({ width: 360, height: 740 });
    await settle(guest);
    await expectNoSideScroll(guest, "answer");
  });
});
