"use client";

import { FileWarning } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { numberFormat } from "@/shared/lib";
import type { WorkbookCheck } from "../model/schema";

export function WorkbookCheckView({ check }: { check: WorkbookCheck }) {
  const t = useTranslations("entities.document.check");
  const locale = useLocale();
  const numbers = numberFormat(locale);

  if (check.status !== "done") {
    return (
      <p
        role={check.status === "pending" ? "status" : undefined}
        className={check.status === "failed" ? "text-sm text-fg-danger" : "text-sm text-fg-muted"}
      >
        {t(check.status)}
      </p>
    );
  }
  if (check.findings.length === 0) {
    return <p className="text-sm text-fg-muted">{t("clean")}</p>;
  }
  return (
    <ul
      aria-label={t("title")}
      className="flex flex-col gap-2 rounded-lg border border-highlight/80 bg-surface p-3 text-sm text-fg"
    >
      {check.findings.map(({ code, details }) => (
        <li key={code} className="flex items-start gap-2">
          <FileWarning aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-warning" />
          <span className="min-w-0 break-words">
            {t(`findings.${code}`, {
              count: numbers.format(details.count),
              total: numbers.format(details.total ?? 0),
            })}
            {details.places.length > 0 ? (
              <span className="block text-xs text-fg-muted">
                {t("places", { items: details.places.join(", ") })}
              </span>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
