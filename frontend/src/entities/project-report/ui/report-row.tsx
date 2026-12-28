"use client";

import { Paperclip } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn, dayFormat, numberFormat } from "@/shared/lib";
import { Mark, noticeClass, tileClass, wellClass, type MarkTone } from "@/shared/ui";
import { reportFileUrl } from "../api/report-api";
import type { ProjectReport, ProjectReportStatus } from "../model/schema";

const tones: Record<ProjectReportStatus, MarkTone> = {
  due: "none",
  submitted: "info",
  accepted: "good",
  returned: "bad",
};

interface ReportRowProps {
  item: ProjectReport;
  title: string;
  hideFigures?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}

export function ReportRow({ item, title, hideFigures = false, actions, children }: ReportRowProps) {
  const t = useTranslations("entities.project-report");
  const locale = useLocale();
  const day = dayFormat(locale);
  const count = numberFormat(locale, { maximumFractionDigits: 0 });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const figures = [
    { key: "revenue", value: item.revenue === null ? null : money.format(item.revenue) },
    { key: "profit", value: item.net_profit === null ? null : money.format(item.net_profit) },
    { key: "jobs", value: item.jobs === null ? null : count.format(item.jobs) },
  ] as const;
  const filled = figures.some((figure) => figure.value !== null);

  return (
    <li className={cn(tileClass, "flex flex-col gap-4 p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="font-serif text-xl leading-7 font-semibold text-fg">{title}</h3>
          <p className="text-sm text-fg-muted">
            {item.submitted_on && item.status !== "returned"
              ? t("submitted", { date: day(item.submitted_on) })
              : t("due", { date: day(item.due_on) })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Mark tone={item.overdue ? "bad" : tones[item.status]}>
            {t(item.overdue ? "overdue" : `statuses.${item.status}`)}
          </Mark>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      </div>
      {filled && !hideFigures ? (
        <dl className="grid gap-3 @min-[36rem]:grid-cols-3">
          {figures.map(({ key, value }) => (
            <div
              key={key}
              className={cn(
                wellClass,
                "flex min-w-0 flex-col-reverse justify-end gap-0.5 px-4 py-3",
              )}
            >
              <dt className="text-sm text-fg-muted">{t(`figures.${key}`)}</dt>
              <dd className="font-serif text-xl leading-7 font-semibold break-words text-fg">
                {value ?? t("figures.none")}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {item.comment ? (
        <p className="max-w-[60rem] text-sm break-words text-fg">
          {t("comment", { text: item.comment })}
        </p>
      ) : null}
      {item.note ? (
        <p className={cn(noticeClass, "max-w-[60rem] px-3 py-2.5 text-sm break-words")}>
          {t("note", { text: item.note })}
        </p>
      ) : null}
      {item.file ? (
        <a
          href={reportFileUrl(item.file.id)}
          download
          className="inline-flex w-fit items-center gap-1.5 text-sm break-all text-fg-brand underline-offset-4 hover:underline"
        >
          <Paperclip aria-hidden="true" className="size-4 shrink-0" />
          {item.file.filename}
        </a>
      ) : null}
      {children}
    </li>
  );
}
