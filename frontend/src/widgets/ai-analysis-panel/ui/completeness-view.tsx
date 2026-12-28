"use client";

import { useTranslations } from "next-intl";
import type { CompletenessResult, PlanSection } from "@/entities/ai-analysis";
import { cn } from "@/shared/lib";
import { Mark, Meter, type MarkTone } from "@/shared/ui";
import { cellStyle, DataTable, headStyle, rowStyle } from "./data-table";

const tones: Record<PlanSection["status"], MarkTone> = {
  present: "good",
  partial: "warning",
  missing: "bad",
  unverified: "none",
};

export function CompletenessView({ result }: { result: CompletenessResult }) {
  const t = useTranslations("widgets.ai-analysis-panel.plan");
  const { present, partial, missing, unverified } = result.counts;

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold text-fg">
          {t("covered", { present, total: result.sections.length })}
        </p>
        <Meter
          value={present / Math.max(result.sections.length, 1)}
          tone="good"
          className="my-2 max-w-md"
        />
        <p className="text-fg-muted">{t("counts", { partial, missing, unverified })}</p>
        <p className="text-fg-muted">{t("note")}</p>
      </div>
      <DataTable caption={t("caption")} columns={[t("section"), t("state"), t("proof")]}>
        {result.sections.map((section) => (
          <tr key={section.code} data-status={section.status} className={rowStyle}>
            <th scope="row" className={headStyle}>
              {t(`sections.${section.code}`)}
            </th>
            <td data-label={t("state")} className={cellStyle}>
              <Mark tone={tones[section.status]} className="whitespace-nowrap">
                {t(`statuses.${section.status}`)}
              </Mark>
            </td>
            <td data-label={t("proof")} className={cn(cellStyle, "text-fg-muted")}>
              {section.quote ? (
                <>
                  <q className="italic">{section.quote}</q>
                  {section.page ? ` ${t("page", { page: section.page })}` : null}
                </>
              ) : null}
              {section.lacks ? (
                <span className="block text-fg">{t("lacks", { text: section.lacks })}</span>
              ) : null}
              {section.status === "unverified" ? (
                <span className="block text-xs text-fg-warning">
                  {section.quote ? t("quoteNotFound") : t("noAnswer")}
                </span>
              ) : null}
              {section.status === "missing" ? "—" : null}
            </td>
          </tr>
        ))}
      </DataTable>
    </div>
  );
}
