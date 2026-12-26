import messages from "@messages/ru.json";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { CompanyPeople } from "./company-people";

function show(snapshot: unknown) {
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <CompanyPeople snapshot={snapshot} />
    </NextIntlClientProvider>,
  );
}

describe("CompanyPeople", () => {
  it("shows owners, managers and masked accounts", () => {
    show({
      founders: [{ full_name: "Асанов Эмиль", share_percent: 60.5, is_beneficiary: true }],
      managers: [{ full_name: "Асанова Айжан", position: null }],
      accounts: [{ bank: "Демо Банк", currency: "KGS", last_digits: "0421" }],
    });

    expect(screen.getByText("60,5%, конечный владелец")).toBeTruthy();
    expect(screen.getByText("руководитель")).toBeTruthy();
    expect(screen.getByText("KGS, •••• 0421")).toBeTruthy();
  });

  it("stays silent for applications submitted before the profile was extended", () => {
    const { container } = show({ legal_name: "ОсОО «Ала-Тоо Агро»" });

    expect(container.textContent).toBe("");
  });
});
