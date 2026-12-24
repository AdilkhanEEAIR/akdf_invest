import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { referenceKeys } from "@/entities/reference";
import type { EvaluationResult } from "@/entities/rule-evaluation";
import { RuleResults } from "./rule-results";

const evaluation: EvaluationResult = {
  overall: "not_eligible",
  results: [
    {
      code: "R-002",
      status: "pass",
      severity: "blocking",
      actual: "equity",
      threshold: ["equity"],
      unit: "code",
      explanation: "Запрошено участие фонда в капитале",
    },
    {
      code: "R-003",
      status: "fail",
      severity: "blocking",
      actual: 60,
      threshold: 49,
      unit: "percent",
      explanation: "Доля фонда 60% превышает предел 49% от стоимости проекта",
    },
    {
      code: "R-006",
      status: "fail",
      severity: "warning",
      actual: "trade",
      threshold: ["energy"],
      unit: "code",
      explanation: "Отрасль проекта не входит в приоритетные",
    },
  ],
};

function renderResults(shown: EvaluationResult = evaluation) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(referenceKeys.sectors, [
    {
      id: "s1",
      code: "energy",
      name_ru: "Энергетика",
      name_ky: "Энергетика",
      name_en: "Energy",
      is_active: true,
      is_priority: true,
    },
  ]);
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <RuleResults evaluation={shown} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("RuleResults", () => {
  it("shows the overall result and every rule with its explanation", () => {
    renderResults();

    expect(screen.getByRole("status").textContent).toBe("Проект не подходит под условия фонда");
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    const share = within(items[1] ?? document.body);
    expect(share.getByText("Доля фонда")).toBeTruthy();
    expect(share.getByText("Не выполнено").getAttribute("data-status")).toBe("fail");
    expect(share.getByText("60%")).toBeTruthy();
    expect(share.getByText("49%")).toBeTruthy();
  });

  it("folds the met rules into one line each for the analyst", () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <RuleResults evaluation={evaluation} dense />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const [met, failed] = screen.getAllByRole("listitem");
    expect(met?.getAttribute("data-status")).toBe("pass");
    expect(met?.textContent).toContain("Форма финансирования");
    expect(met?.textContent).toContain("Факт:");
    expect(
      within(met ?? document.body).queryByText("Запрошено участие фонда в капитале"),
    ).toBeNull();
    expect(
      within(failed ?? document.body).getByText(
        "Доля фонда 60% превышает предел 49% от стоимости проекта",
      ),
    ).toBeTruthy();
  });

  it("names codes and marks a warning separately from a failure", () => {
    renderResults();

    const [financing, , sector] = screen.getAllByRole("listitem");
    expect(within(financing ?? document.body).getAllByText("участие в капитале")).toHaveLength(2);
    const sectorItem = within(sector ?? document.body);
    expect(sectorItem.getByText("Замечание").getAttribute("data-status")).toBe("warning");
    expect(sectorItem.getByText("Энергетика")).toBeTruthy();
  });

  it("counts a long list of sectors instead of naming every one", () => {
    const threshold = [
      "energy",
      "trade",
      "tourism",
      "textile",
      "transport",
      "gas_industry",
      "other",
    ];
    const sector = evaluation.results.filter((result) => result.code === "R-006");
    renderResults({ ...evaluation, results: sector.map((result) => ({ ...result, threshold })) });

    expect(screen.getByText("7 отраслей из списка фонда")).toBeTruthy();
  });
});
