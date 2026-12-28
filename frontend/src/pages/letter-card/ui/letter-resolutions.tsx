"use client";

import { useLocale, useTranslations } from "next-intl";
import { AssignmentMark } from "@/entities/assignment";
import type { LetterResolution } from "@/entities/letter";
import { cn, dayFormat } from "@/shared/lib";
import { Avatar, DayLeaf, tileClass, wellClass } from "@/shared/ui";

export function LetterResolutions({ resolutions }: { resolutions: readonly LetterResolution[] }) {
  const t = useTranslations("pages.letter-card.resolutions");
  const day = dayFormat(useLocale());

  return (
    <ul className="flex flex-col gap-4">
      {resolutions.map((item) => (
        <li key={item.id} className={cn(tileClass, "flex flex-col gap-4 p-5")}>
          <div className="flex gap-4">
            <DayLeaf date={new Date(`${item.due_on}T00:00:00Z`)} timeZone="UTC" />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-serif text-lg leading-7 font-semibold break-words whitespace-pre-line text-fg">
                {item.text}
              </p>
              <p className="text-sm text-fg-muted">
                {t("head", { name: item.author_name, date: day(item.due_on) })}
              </p>
            </div>
          </div>
          <ul className={cn(wellClass, "flex flex-col gap-4")}>
            {item.executors.map((executor) => (
              <li key={executor.assignment_id} className="flex gap-3">
                <Avatar name={executor.name} className="bg-inverse text-fg-on-inverse" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <span className="min-w-0 font-medium break-words text-fg">{executor.name}</span>
                    <span className="flex flex-wrap items-center gap-x-3">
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
                </div>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
