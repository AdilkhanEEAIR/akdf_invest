"use client";

import { useLocale, useTranslations } from "next-intl";
import { AssignmentMark } from "@/entities/assignment";
import type { LetterResolution } from "@/entities/letter";
import { cn, dayFormat } from "@/shared/lib";
import { insetClass } from "@/shared/ui";

export function LetterResolutions({ resolutions }: { resolutions: readonly LetterResolution[] }) {
  const t = useTranslations("pages.letter-card.resolutions");
  const day = dayFormat(useLocale());

  return (
    <ul className="flex flex-col gap-4">
      {resolutions.map((item) => (
        <li key={item.id} className={cn(insetClass, "flex flex-col gap-3")}>
          <div className="flex flex-col gap-1">
            <p className="text-sm text-fg-muted">
              {t("head", { name: item.author_name, date: day(item.due_on) })}
            </p>
            <p className="break-words whitespace-pre-line text-fg">{item.text}</p>
          </div>
          <ul className="flex flex-col border-t border-line">
            {item.executors.map((executor) => (
              <li
                key={executor.assignment_id}
                className="flex flex-col gap-1 border-b border-line py-2.5 last:border-b-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-fg">{executor.name}</span>
                  <span className="flex items-center gap-2">
                    {executor.is_overdue ? (
                      <span className="text-sm font-semibold text-fg-danger">{t("overdue")}</span>
                    ) : null}
                    <AssignmentMark status={executor.status} />
                  </span>
                </div>
                {executor.report ? (
                  <p className="text-sm break-words whitespace-pre-line text-fg-muted">
                    {executor.report}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
