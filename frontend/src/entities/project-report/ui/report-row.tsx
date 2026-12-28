"use client";

import { Paperclip } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn, dayFormat, numberFormat } from "@/shared/lib";
import { insetClass, Mark, type MarkTone } from "@/shared/ui";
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
    item.revenue === null ? null : t("revenue", { value: money.format(item.revenue) }),
    item.net_profit === null ? null : t("profit", { value: money.format(item.net_profit) }),
    item.jobs === null ? null : t("jobs", { value: count.format(item.jobs) }),
  ].filter((text) => text !== null);

  return (
    <li className={cn(insetClass, "flex flex-col gap-4")}>
      <div className="flex flex-col gap-3 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-semibold text-fg">{title}</h3>
            <Mark tone={item.overdue ? "bad" : tones[item.status]}>
              {t(item.overdue ? "overdue" : `statuses.${item.status}`)}
            </Mark>
          </div>
          <p className="text-sm text-fg-muted">
            {item.submitted_on && item.status !== "returned"
              ? t("submitted", { date: day(item.submitted_on) })
              : t("due", { date: day(item.due_on) })}
          </p>
          {figures.length > 0 && !hideFigures ? (
            <p className="text-sm text-fg tabular-nums">{figures.join(" · ")}</p>
          ) : null}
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
              href={reportFileUrl(item.file.id)}
              download
              className="inline-flex w-fit items-center gap-1.5 text-sm break-all text-fg-brand underline-offset-4 hover:underline"
            >
              <Paperclip aria-hidden="true" className="size-4 shrink-0" />
              {item.file.filename}
            </a>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
    </li>
  );
}
