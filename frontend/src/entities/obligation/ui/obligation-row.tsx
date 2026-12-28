"use client";

import { Paperclip } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn, dateTimeFormat } from "@/shared/lib";
import { DayLeaf, tileClass, Mark, type MarkTone } from "@/shared/ui";
import { projectFileUrl } from "../api/obligation-api";
import type { Obligation, ObligationStatus } from "../model/schema";

const tones: Record<ObligationStatus, MarkTone> = {
  open: "none",
  submitted: "info",
  fulfilled: "good",
  breached: "bad",
  waived: "none",
};

interface ObligationRowProps {
  item: Obligation;
  forCompany?: boolean;
  children?: ReactNode;
}

export function ObligationRow({ item, forCompany = false, children }: ObligationRowProps) {
  const t = useTranslations("entities.obligation");
  const locale = useLocale();
  const day = dateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const kind = item.period ? t(`periods.${item.period}`) : t(`kinds.${item.kind}`);
  const due = item.due_on
    ? t("due", { date: day.format(new Date(`${item.due_on}T00:00:00Z`)) })
    : t("noDue");

  return (
    <li
      className={cn(
        tileClass,
        "p-5 flex flex-col gap-4 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between",
      )}
    >
      <div className="flex min-w-0 items-start gap-4">
        {item.due_on ? (
          <DayLeaf
            date={new Date(item.due_on)}
            timeZone="UTC"
            tone={
              item.overdue
                ? "late"
                : item.status === "fulfilled" || item.status === "waived"
                  ? "calm"
                  : "brand"
            }
          />
        ) : null}
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-lg leading-7 font-semibold break-words text-fg">{item.title}</p>
            <Mark tone={item.overdue ? "bad" : tones[item.status]}>
              {item.overdue
                ? t("overdue")
                : t(forCompany && item.status === "submitted" ? "sent" : `statuses.${item.status}`)}
            </Mark>
          </div>
          <p className="text-sm text-fg-muted">{`${kind} · ${due}`}</p>
          {item.comment ? (
            <p className="max-w-[44rem] text-sm break-words text-fg">
              {t("comment", { text: item.comment })}
            </p>
          ) : null}
          {item.note ? (
            <p className="max-w-[44rem] text-sm break-words text-fg">
              {t("note", { text: item.note })}
            </p>
          ) : null}
          {item.file ? (
            <a
              href={projectFileUrl(item.file.id)}
              download
              className="inline-flex w-fit items-center gap-1.5 text-sm break-all text-fg-brand underline-offset-4 hover:underline"
            >
              <Paperclip aria-hidden="true" className="size-4 shrink-0" />
              {item.file.filename}
            </a>
          ) : null}
        </div>
      </div>
      {children ? <div className="flex shrink-0 flex-wrap gap-2">{children}</div> : null}
    </li>
  );
}
