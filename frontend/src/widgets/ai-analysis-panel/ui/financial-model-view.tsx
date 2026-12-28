"use client";

import { useLocale, useTranslations } from "next-intl";
import type { FinancialModelResult, FlowIndicators, FormCheck } from "@/entities/ai-analysis";
import { cn, numberFormat } from "@/shared/lib";
import { Mark, noticeClass, StateGlyph, type MarkTone } from "@/shared/ui";
import { cellStyle, DataTable, headStyle, rowStyle } from "./data-table";

const formTones: Record<FormCheck["status"], MarkTone> = {
  match: "good",
  mismatch: "bad",
  missing_in_document: "warning",
  not_comparable: "none",
};

function useFormats() {
  const t = useTranslations("widgets.ai-analysis-panel.model");
  const locale = useLocale();
  const whole = numberFormat(locale, { maximumFractionDigits: 0 });
  const precise = numberFormat(locale, { maximumFractionDigits: 1 });
  return {
    t,
    whole: (value: number) => whole.format(value),
    precise: (value: number) => precise.format(value),
    irr: (flow: FlowIndicators) =>
      flow.irr_percent === null ? t("undefined") : `${precise.format(flow.irr_percent)}%`,
    payback: (flow: FlowIndicators) =>
      flow.payback_months === null
        ? t("noPayback")
        : t("months", { value: precise.format(flow.payback_months) }),
  };
}

function KeyFigures({ result, base }: { result: FinancialModelResult; base: FlowIndicators }) {
  const { t, whole, precise, irr, payback } = useFormats();
  const threshold = precise(result.minimum_irr_percent);
  return (
    <dl className="grid gap-4 @min-[36rem]:grid-cols-3">
      <div className="flex flex-col gap-1">
        <dt className="text-fg-muted">{t("irr")}</dt>
        <dd className="flex flex-col items-start gap-1.5">
          <span className="text-2xl font-semibold text-fg tabular-nums">{irr(base)}</span>
          {result.below_minimum === null ? null : (
            <Mark tone={result.below_minimum ? "warning" : "good"}>
              {t(result.below_minimum ? "below" : "above", { value: threshold })}
            </Mark>
          )}
          {base.irr_reason ? (
            <span className="text-xs text-fg-muted">{t(`irrReasons.${base.irr_reason}`)}</span>
          ) : null}
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-fg-muted">{t("payback")}</dt>
        <dd className="text-2xl font-semibold text-fg tabular-nums">{payback(base)}</dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-fg-muted">{t("total")}</dt>
        <dd className="text-2xl font-semibold text-fg tabular-nums">{whole(base.total)}</dd>
      </div>
    </dl>
  );
}

function Scenarios({ result, base }: { result: FinancialModelResult; base: FlowIndicators }) {
  const { t, whole, irr, payback } = useFormats();
  const lines = [{ code: "base" as const, result: base }, ...result.scenarios];
  return (
    <section className="flex flex-col gap-2">
      <h4 className="font-medium">{t("scenarios.title")}</h4>
      <DataTable
        caption={t("scenarios.caption")}
        columns={[t("scenarios.name"), t("irr"), t("payback"), t("total")]}
      >
        {lines.map((line) => (
          <tr key={line.code} className={rowStyle}>
            <th scope="row" className={headStyle}>
              {t(`scenarios.${line.code}`)}
            </th>
            {line.result ? (
              <>
                <td data-label={t("irr")} className={cn(cellStyle, "tabular-nums")}>
                  {irr(line.result)}
                </td>
                <td data-label={t("payback")} className={cn(cellStyle, "tabular-nums")}>
                  {payback(line.result)}
                </td>
                <td data-label={t("total")} className={cn(cellStyle, "tabular-nums")}>
                  {whole(line.result.total)}
                </td>
              </>
            ) : (
              <td colSpan={3} className={cn(headStyle, "font-normal text-fg-muted")}>
                {t("scenarios.notCounted")}
              </td>
            )}
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

function SourceRows({ rows }: { rows: FinancialModelResult["rows"] }) {
  const { t, whole } = useFormats();
  return (
    <section className="flex flex-col gap-2">
      <h4 className="font-medium">{t("rows.title")}</h4>
      <DataTable
        caption={t("rows.caption")}
        columns={[t("rows.name"), t("rows.address"), t("rows.state")]}
      >
        {rows.map((row) => (
          <tr key={row.name} className={rowStyle}>
            <th scope="row" className={headStyle}>
              {t(`rows.names.${row.name}`)}
            </th>
            <td data-label={t("rows.address")} className={cn(cellStyle, "break-words")}>
              {row.sheet && row.range ? `${row.sheet}!${row.range}` : "—"}
              {row.multiplier !== null && row.multiplier !== 1 ? (
                <span className="block text-xs text-fg-muted">
                  {t("rows.multiplier", { value: whole(row.multiplier) })}
                </span>
              ) : null}
            </td>
            <td
              data-label={t("rows.state")}
              className={cn(cellStyle, row.problem ? "text-fg-warning" : "text-fg-muted")}
            >
              {row.problem ? t(`rows.problems.${row.problem}`) : t("rows.used")}
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

function FormComparison({ checks }: { checks: FormCheck[] }) {
  const { t, whole, precise } = useFormats();
  return (
    <section className="flex flex-col gap-2">
      <h4 className="font-medium">{t("form.title")}</h4>
      <p className="text-fg-muted">{t("form.hint")}</p>
      <DataTable
        caption={t("form.caption")}
        columns={[t("form.name"), t("form.form"), t("form.model"), t("form.state")]}
      >
        {checks.map((check) => (
          <tr key={check.field} data-status={check.status} className={rowStyle}>
            <th scope="row" className={headStyle}>
              {t(`form.fields.${check.field}`)}
            </th>
            <td data-label={t("form.form")} className={cn(cellStyle, "tabular-nums")}>
              {check.form_value === null ? "—" : whole(check.form_value)}
            </td>
            <td data-label={t("form.model")} className={cn(cellStyle, "tabular-nums")}>
              {check.model_value === null ? "—" : whole(check.model_value)}
            </td>
            <td data-label={t("form.state")} className={cellStyle}>
              <Mark tone={formTones[check.status]}>{t(`form.statuses.${check.status}`)}</Mark>
              {check.deviation_percent === null ? null : (
                <span className="mt-1 block text-xs text-fg-muted tabular-nums">
                  {t("form.deviation", {
                    value: `${check.deviation_percent > 0 ? "+" : ""}${precise(check.deviation_percent)}`,
                  })}
                </span>
              )}
            </td>
          </tr>
        ))}
      </DataTable>
    </section>
  );
}

export function FinancialModelView({ result }: { result: FinancialModelResult }) {
  const { t } = useFormats();
  const remarks = [
    result.flow_source === "calculated" ? t("calculated") : null,
    result.base && result.periods === "unknown" ? t("periodsUnknown") : null,
    result.truncated ? t("truncated") : null,
  ].filter((text) => text !== null);

  return (
    <div className="flex flex-col gap-6 text-sm">
      {result.problem ? (
        <p className={cn(noticeClass, "flex items-start gap-2 p-3")}>
          <StateGlyph tone="warning" state="attention" className="mt-0.5" />
          {t(`problems.${result.problem}`)}
        </p>
      ) : null}
      {result.base ? <KeyFigures result={result} base={result.base} /> : null}
      <div className="flex flex-col gap-1 text-fg-muted">
        <p>{t("note")}</p>
        {remarks.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
      {result.base ? <Scenarios result={result} base={result.base} /> : null}
      <FormComparison checks={result.form} />
      <SourceRows rows={result.rows} />
    </div>
  );
}
