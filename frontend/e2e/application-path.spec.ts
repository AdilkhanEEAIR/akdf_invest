import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./environment";
import { check, expectAccessible, open, press, signIn } from "./helpers";
import { textPdf } from "./pdf";

const run = Date.now().toString().slice(-8);
const applicant = {
  email: `applicant.${run}@example.test`,
  password: "e2e-applicant-password",
  inn: `990000${run}`,
};
const projectTitle = `Сушильный цех ${run}`;

async function next(page: Page, name = "Сохранить и продолжить") {
  await page.getByRole("button", { name }).click();
}

test("an application goes from registration to the board decision", async ({ browser }) => {
  const company = await open(browser);

  await test.step("an administrator turns voting on", async () => {
    const admin = await open(browser);
    await signIn(admin, E2E.adminEmail, E2E.staffPassword);
    await admin.goto("/ru/admin/fund-profile?section=voting");
    await admin.getByRole("switch", { name: "Решение принимают голосованием" }).check();
    await admin.getByLabel("Кворум, человек").fill("3");
    await expectAccessible(admin, "route and voting settings");
    await admin.getByRole("button", { name: "Сохранить", exact: true }).click();
    const confirm = admin.getByRole("alertdialog", { name: "Сохранить профиль фонда?" });
    await expect(confirm.getByText("Голосование включено, кворум 3")).toBeVisible();
    await confirm.getByRole("button", { name: "Сохранить" }).click();
    await expect(admin.getByText(/^Профиль сохранён, версия/).first()).toBeVisible();
    await admin.context().close();
  });

  await test.step("the project passes the precheck with a 55 percent contribution", async () => {
    await company.goto("/ru/precheck");
    await company
      .getByLabel("Отрасль проекта")
      .selectOption({ label: "Агропромышленный комплекс" });
    await company.getByLabel("Общая стоимость проекта, USD").fill("1000000");
    await company.getByLabel("Собственный вклад, USD").fill("550000");
    await company.getByLabel("Запрашиваемая сумма, USD").fill("400000");
    await company.getByLabel("Срок инвестиции, месяцев").fill("60");
    await expect(company.getByText(/^Это 55% стоимости, условие 51% выполнено$/)).toBeVisible();
    await company.getByRole("button", { name: "Проверить" }).click();
    await expect(company.getByText("Проект подходит под условия фонда")).toBeVisible();
  });

  await test.step("the applicant registers a company", async () => {
    await company.goto("/ru/register");
    await company.getByLabel("ФИО").fill("Тестовый Заявитель");
    await company.getByLabel("Email", { exact: true }).fill(applicant.email);
    await company.getByLabel("Пароль, не короче 10 символов").fill(applicant.password);
    await company.getByLabel("Организационно-правовая форма").selectOption("llc");
    await company.getByLabel("Регион регистрации").selectOption({ index: 1 });
    await company.getByLabel("Полное наименование").fill("ОсОО «Тест Агро»");
    await company.getByLabel("ИНН").fill(applicant.inn);
    await company.getByLabel("Дата регистрации").fill("2019-03-14");
    await company.getByLabel("Юридический адрес").fill("Бишкек, ул. Тестовая, 1");
    await company.getByLabel("Руководитель").fill("Тестовый Заявитель");
    await company.getByLabel("Телефон").fill("+996555000111");
    await company.getByLabel("Email компании").fill("office@example.test");
    await company.getByLabel("Число сотрудников").fill("25");
    await company.getByRole("button", { name: "Зарегистрироваться" }).click();
    await expect(company).toHaveURL(/\/ru\/applicant$/);
  });

  let applicationPath = "";

  await test.step("the applicant fills the wizard and submits", async () => {
    await company.getByRole("button", { name: "Новая заявка" }).first().click();
    await expect(company).toHaveURL(/\/applicant\/applications\/[\w-]+\/edit/);
    await company.getByRole("button", { name: "Добавить учредителя" }).click();
    await company.getByLabel("ФИО или название, учредитель 1").fill("Тестовый Заявитель");
    await company.getByLabel("Доля 1, %").fill("100");
    await expect(company.getByText("Всего 100%")).toBeVisible();
    await next(company);

    await company.getByLabel("Название проекта").fill(projectTitle);
    await company.getByLabel("Отрасль").selectOption({ label: "Агропромышленный комплекс" });
    await company.getByLabel("Регион реализации").selectOption({ index: 1 });
    await company
      .getByLabel("Описание проекта")
      .fill(
        "Цех сушки фруктов и овощей мощностью две тонны в сутки. Сырьё покупаем у фермеров " +
          "Чуйской долины по долгосрочным договорам, продукцию продаём сетям в Бишкеке и " +
          "отправляем на экспорт в Казахстан. Оборудование уже выбрано, участок в аренде.",
      );
    await company
      .getByLabel("Цели и ожидаемый результат")
      .fill("Тридцать рабочих мест, выручка девятьсот тысяч долларов на третий год работы.");
    await company.getByLabel("Новые рабочие места").fill("30");
    const start = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    await company.getByLabel("Плановая дата начала").fill(start);
    await company.getByLabel("Срок реализации, месяцев").fill("12");
    for (const group of await company.getByRole("radiogroup").all()) {
      await group.getByLabel("Нет").check();
    }
    await next(company);

    await company.getByLabel("Форма финансирования").selectOption("equity");
    await company.getByLabel("Общая стоимость проекта, USD").fill("1000000");
    await company.getByLabel("Запрашиваемая сумма, USD").fill("400000");
    await company.getByLabel("Собственный вклад, USD").fill("550000");
    await company.getByLabel("Другие источники, USD").fill("50000");
    await company.getByLabel("Срок инвестиции, месяцев").fill("60");
    await company.getByLabel("Выручка за последний год, USD").fill("300000");
    await company.getByLabel("Плановая годовая выручка, USD").fill("900000");
    await company.getByLabel("Плановая годовая чистая прибыль, USD").fill("150000");
    await company.getByLabel("Срок окупаемости, месяцев").fill("48");
    await company.getByLabel("Способ выхода фонда").selectOption("founders_buyback");
    await next(company);

    for (const [kind, file] of [
      ["Бизнес-план", "fruit-processing.pdf"],
      ["Финансовая модель", "financial-model.xlsx"],
    ] as const) {
      await company.getByLabel(`Выбрать файл: ${kind}`).setInputFiles(`${E2E.samples}/${file}`);
      await expect(company.getByText(file)).toBeVisible();
    }
    for (const [kind, file] of [
      ["Свидетельство о регистрации", "certificate.pdf"],
      ["Устав", "charter.pdf"],
    ] as const) {
      await company.getByLabel(`Выбрать файл: ${kind}`).setInputFiles({
        name: file,
        mimeType: "application/pdf",
        buffer: textPdf([`Drying plant ${run}. Synthetic document.`]),
      });
      await expect(company.getByText(file)).toBeVisible();
    }
    await next(company, "Продолжить");

    await company.getByLabel(/Подтверждаю достоверность данных/).check();
    await company.getByRole("button", { name: "Отправить заявку" }).click();
    await expect(company.getByText(/Заявка APP-\d+ подана/)).toBeVisible();
    await company.getByRole("link", { name: "Открыть карточку" }).click();
    await expect(company).toHaveURL(/\/applicant\/applications\/[\w-]+$/);
    applicationPath = new URL(company.url()).pathname.replace("/ru/applicant", "");
  });

  const analyst = await open(browser);

  await test.step("the analyst takes the application and asks a question", async () => {
    await signIn(analyst, E2E.analystEmail, E2E.staffPassword);
    await analyst.goto(`/ru/analyst${applicationPath}`);
    await expect(analyst.getByRole("heading", { name: projectTitle })).toBeVisible();
    await expect(analyst.getByText("На рассмотрении").first()).toBeVisible({ timeout: 60_000 });
    await analyst.getByRole("button", { name: "Взять в работу" }).click();
    await analyst.getByRole("button", { name: "Запросить уточнение" }).click();
    await analyst.getByLabel("Что нужно уточнить").fill("Пришлите договоры с фермерами.");
    await analyst.getByRole("button", { name: "Отправить запрос" }).click();
    await expect(analyst.getByText("Запрошены уточнения").first()).toBeVisible();
  });

  await test.step("the applicant answers", async () => {
    await company.reload();
    await expect(company.getByText("Пришлите договоры с фермерами.").first()).toBeVisible();
    await company
      .getByLabel("Ваш ответ")
      .fill("Договоры с тремя хозяйствами подписаны на пять лет.");
    await company.getByRole("button", { name: "Отправить ответ" }).click();
    await expect(company.getByText("На рассмотрении").first()).toBeVisible();
  });

  await test.step("the analyst sees the checks of the model and the plan", async () => {
    await analyst.goto(`/ru/analyst${applicationPath}?tab=ai`);
    const stress = analyst.getByRole("table", { name: "Базовый расчёт и стресс-сценарии" });
    await expect(stress.getByRole("row", { name: /^Как в файле 16,3%/ })).toBeVisible();
    await expect(analyst.getByText("Не ниже порога 8%")).toBeVisible();
    await expect(analyst.getByText("Замечаний к файлу нет.")).toBeVisible();
    await expect(analyst.getByText("5 из 12 разделов раскрыты")).toBeVisible();
    await expectAccessible(analyst, "model and plan checks");
    await analyst.goto(`/ru/analyst${applicationPath}`);
  });

  await test.step("the analyst returns the plan and requests the statements", async () => {
    await analyst.goto(`/ru/analyst${applicationPath}?tab=documents`);
    await analyst.getByRole("button", { name: "Вернуть «Бизнес-план» с замечанием" }).click();
    await analyst.getByLabel("Замечание для заявителя").fill("Нет сметы по статьям");
    await analyst
      .getByRole("button", {
        name: "Запросить «Отчётность за 2 года и последний квартал» у заявителя",
      })
      .click();
    await analyst.getByLabel("Замечание для заявителя").last().fill("Нужна отчётность за 2 года");
    await analyst.getByRole("button", { name: "Отправить замечания (2)" }).click();
    await analyst.getByRole("alertdialog").getByRole("button", { name: "Отправить" }).click();
    await expect(analyst.getByText("Запрошены уточнения").first()).toBeVisible();
  });

  await test.step("the applicant uploads version two and answers", async () => {
    await company.reload();
    await expect(company.getByText("Что исправить: Нет сметы по статьям")).toBeVisible();
    for (const [kind, file] of [
      ["Бизнес-план", "plan-2.pdf"],
      ["Отчётность за 2 года и последний квартал", "statements.pdf"],
    ] as const) {
      await company.getByLabel(`Выбрать файл: ${kind}`).setInputFiles({
        name: file,
        mimeType: "application/pdf",
        buffer: textPdf([`Drying plant ${run}. Budget and statements.`]),
      });
      await expect(company.getByText(file)).toBeVisible();
    }
    await expect(company.getByText(/версия 2/)).toBeVisible();
    await company.getByLabel("Ваш ответ").fill("Загрузили новую версию и отчётность.");
    await company.getByRole("button", { name: "Отправить ответ" }).click();
    await expect(company.getByText("На рассмотрении").first()).toBeVisible();
  });

  await test.step("the analyst accepts every required document", async () => {
    await analyst.reload();
    await expect(analyst.getByText(/Документы: ещё \d/)).toBeVisible();
    await expect(analyst.getByRole("button", { name: "Передать на комитет" })).toHaveCount(0);
    for (const [index, name] of [
      "Бизнес-план",
      "Финансовая модель",
      "Отчётность за 2 года и последний квартал",
      "Свидетельство о регистрации",
      "Устав",
    ].entries()) {
      await analyst.getByRole("button", { name: `Принять «${name}»` }).click();
      await expect(
        analyst.getByText(`Принято ${String(index + 1)} из 5 обязательных`),
      ).toBeVisible();
    }
    await analyst.goto(`/ru/analyst${applicationPath}`);
  });

  await test.step("the analyst writes a conclusion and sends it to the committee", async () => {
    await analyst.reload();
    await expect(analyst.getByText("На рассмотрении").first()).toBeVisible();
    await analyst.getByLabel("Рекомендация").selectOption("approve");
    await analyst
      .getByLabel("Вывод")
      .fill("Проект соответствует правилам фонда, спрос подтверждён договорами с сетями.");
    await analyst.getByLabel("Сильные стороны").fill("Сырьё по договорам, понятный сбыт.");
    await analyst.getByLabel("Риски").fill("Сезонность сырья.");
    await expect(analyst.getByLabel("Сумма, USD")).toHaveValue("400000");
    await analyst
      .getByLabel("Обоснование для заявителя")
      .fill("Проект отвечает приоритетам фонда, доля в пределах профиля.");
    await analyst.getByRole("button", { name: "Сохранить заключение" }).click();
    await expect(analyst.getByText("Заключение сохранено").first()).toBeVisible();
    const path = analyst.getByRole("region", { name: "Путь заявки" });
    for (const stage of ["Концепция", "Экспертиза"]) {
      await analyst.getByRole("button", { name: "Перевести дальше" }).click();
      const move = analyst.getByRole("alertdialog", {
        name: `Перевести заявку на этап «${stage}»?`,
      });
      await move.getByRole("button", { name: "Перевести" }).click();
      await expect(path.locator("[aria-current=step]")).toContainText(stage);
    }
    await expect(analyst.getByText("Последний этап рассмотрения")).toBeVisible();
    await analyst.getByRole("button", { name: "Передать на комитет" }).click();
    const confirm = analyst.getByRole("alertdialog", { name: /на комитет\?$/ });
    await expect(confirm.getByRole("button", { name: "Отмена" })).toBeFocused();
    await confirm.getByRole("button", { name: "Передать" }).click();
    await expect(analyst.getByText("На комитете").first()).toBeVisible();
  });

  await test.step("three board members approve by voting", async () => {
    for (const [index, email] of [
      E2E.boardEmail,
      E2E.secondBoardEmail,
      E2E.thirdBoardEmail,
    ].entries()) {
      const board = await open(browser);
      await signIn(board, email, E2E.staffPassword);
      await board.goto(`/ru/board${applicationPath}`);
      await expect(board.getByRole("heading", { name: projectTitle })).toBeVisible();
      await expect(board.getByText(`Проголосовали ${String(index)} из 3, кворум 3`)).toBeVisible();
      const confirm = board.getByRole("alertdialog", { name: "Ваш голос: «За»?" });
      if (index === 0) {
        await expectAccessible(board, "voting");
        await check(board, board.getByLabel("За", { exact: true }), "За");
        await press(board, board.getByRole("button", { name: "Проголосовать" }), "vote");
        await expect(confirm.getByRole("button", { name: "Отмена" })).toBeFocused();
        await expectAccessible(board, "vote confirmation");
        await press(board, confirm.getByRole("button", { name: "Проголосовать" }), "confirm");
      } else {
        await board
          .getByRole("region", { name: /^Ваш голос/ })
          .getByText("За", { exact: true })
          .click();
        await board.getByRole("button", { name: "Проголосовать" }).click();
        await confirm.getByRole("button", { name: "Проголосовать" }).click();
      }
      await expect(board.getByText("Голос принят").first()).toBeVisible();
      await expect(
        board.getByText(index < 2 ? "Ваш голос принят. Ждём остальных." : "Одобрена").first(),
      ).toBeVisible();
      if (index > 0) {
        await expectAccessible(board, index < 2 ? "waiting for votes" : "voting results");
      }
      await board.context().close();
    }
  });

  await test.step("the analyst downloads the protocol of the vote", async () => {
    await analyst.goto(`/ru/analyst${applicationPath}/reports`);
    await analyst.getByRole("button", { name: "Сформировать: Протокол правления" }).click();
    const link = analyst.getByRole("link", { name: /^Скачать .+\.docx$/ });
    await expect(link).toBeVisible();
    const download = analyst.waitForEvent("download");
    await link.click();
    expect(
      readFileSync(await (await download).path())
        .subarray(0, 2)
        .toString(),
    ).toBe("PK");
  });

  await test.step("the analyst downloads the dossier with the inventory", async () => {
    await analyst.getByRole("button", { name: "Сформировать: Досье проекта" }).click();
    const link = analyst.getByRole("link", { name: /^Скачать .+-dossier\.zip$/ });
    await expect(link).toBeVisible();
    const download = analyst.waitForEvent("download");
    await link.click();
    const names = readFileSync(await (await download).path()).toString("latin1");
    for (const name of ["00-inventory.docx", "04-board-protocol.docx", "documents/01-"]) {
      expect(names).toContain(name);
    }
  });

  await test.step("the applicant sees the decision without the votes", async () => {
    await company.reload();
    await expect(company.getByText("Одобрена").first()).toBeVisible();
    const decision = company.getByRole("region", { name: "Заявка одобрена" });
    await expect(decision.getByText("Сумма 400 000 $, доля фонда 40%")).toBeVisible();
    await expect(decision.getByText(/Проект отвечает приоритетам фонда/)).toBeVisible();
    await expect(company.getByText(/Голосование|Воздержа/)).toHaveCount(0);
  });
});
