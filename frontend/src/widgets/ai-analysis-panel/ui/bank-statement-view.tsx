"use client";

import { TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { BankStatementResult } from "@/entities/ai-analysis";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import { Mark, type MarkTone } from "@/shared/ui";
import { cellStyle, DataTable, headStyle, rowStyle } from "./data-table";
import { monthDate, TurnoverChart } from "./turnover-chart";

const MOSTLY_ONE = 50;
const balanceTones: Record<BankStatementResult["reconciliation"], MarkTone> = {
  match: "good",
  mismatch: "bad",
  unknown: "none",
};

interface Fact {
  term: string;
  value: ReactNode;
  mark?: { tone: MarkTone; text: string } | null;
  note?: string | null;
}

function useFacts(result: BankStatementResult): Fact[] {
  const t = useTranslations("widgets.ai-analysis-panel.statement");
  const locale = useLocale();
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const precise = numberFormat(locale, { maximumFractionDigits: 1 });
  const currency = result.currency ?? "";
  const money = (value: number, unit = currency) => `${number.format(value)} ${unit}`.trim();
  const { top_payer: payer, form } = result;
  const facts: Fact[] = [
    payer
      ? {
          term: t("payer"),
          value: `${precise.format(payer.share_percent)}%`,
          note: payer.name,
          mark: payer.share_percent > MOSTLY_ONE ? { tone: "warning", text: t("payerMost") } : null,
        }
      : { term: t("payer"), value: "—", note: t("payerUnknown") },
    {
      term: t("balance"),
      value: result.closing === null ? "—" : money(result.closing),
      note:
        result.difference === null ? null : t("difference", { value: money(result.difference) }),
      mark: {
        tone: balanceTones[result.reconciliation],
        text: t(`reconciliation.${result.reconciliation}`),
      },
    },
  ];
  if (form) {
    facts.push({
      term: t("form"),
      value: form.statement_value === null ? "—" : money(form.statement_value, "USD"),
      note: form.reason
        ? t(`formReasons.${form.reason}`)
        : t("formValue", { value: money(form.form_value ?? 0, "USD") }),
      mark: form.reason
        ? null
        : {
            tone: form.status === "match" ? "good" : "warning",
            text:
              form.deviation_percent === null
                ? t("formDiffers")
                : t("deviation", {
                    value: `${form.deviation_percent > 0 ? "+" : ""}${precise.format(form.deviation_percent)}`,
                  }),
          },
    });
  }
  return facts;
}

export function BankStatementView({ result }: { result: BankStatementResult }) {
  const t = useTranslations("widgets.ai-analysis-panel.statement");
  const locale = useLocale();
  const whole = numberFormat(locale, { maximumFractionDigits: 0 });
  const month = dateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const facts = useFacts(result);

  if (result.problem) {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-highlight/80 bg-surface p-3 text-sm text-fg">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-warning" />
        {t(`problems.${result.problem}`)}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6 text-sm">
      <p className="text-base text-fg">
        {t("answer", {
          count: result.months.length,
          credit: `${whole.format(result.credit)} ${result.currency ?? ""}`.trim(),
          empty: result.empty_months,
        })}
      </p>
      <dl className="grid gap-x-6 gap-y-4 @min-[36rem]:grid-cols-3">
        {facts.map((fact) => (
          <div key={fact.term} className="flex min-w-0 flex-col gap-1">
            <dt className="text-fg-muted">{fact.term}</dt>
            <dd className="flex flex-col items-start gap-1.5">
              <span className="text-xl font-semibold text-fg tabular-nums">{fact.value}</span>
              {fact.mark ? <Mark tone={fact.mark.tone}>{fact.mark.text}</Mark> : null}
              {fact.note ? <span className="break-words text-fg-muted">{fact.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <section className="flex flex-col gap-3">
        <h4 className="font-medium">{t("byMonth")}</h4>
        <TurnoverChart months={result.months} />
        <details>
          <summary className="w-fit cursor-pointer rounded font-medium text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand">
            {t("table")}
          </summary>
          <div className="pt-3">
            <DataTable caption={t("byMonth")} columns={[t("monthName"), t("credit"), t("debit")]}>
              {result.months.map((item) => (
                <tr key={item.month} className={rowStyle}>
                  <th scope="row" className={headStyle}>
                    {month.format(monthDate(item.month))}
                  </th>
                  <td data-label={t("credit")} className={cn(cellStyle, "tabular-nums")}>
                    {whole.format(item.credit)}
                  </td>
                  <td data-label={t("debit")} className={cn(cellStyle, "tabular-nums")}>
                    {whole.format(item.debit)}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        </details>
      </section>
      <div className="flex flex-col gap-1 text-fg-muted">
        <p>{t("boundary")}</p>
        {result.other_tables > 0 ? <p>{t("otherTables", { count: result.other_tables })}</p> : null}
      </div>
    </div>
  );
}
