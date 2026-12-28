"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import { coverLinkClass, liftClass, riseStyle, surfaceClass, UpdatedMark } from "@/shared/ui";
import { openStatuses, type ApplicationListItem, type ApplicationStatus } from "../model/schema";
import { StageProgress } from "./stage-progress";
import { StatusBadge } from "./status-badge";

const actionable: readonly ApplicationStatus[] = [
  "draft",
  "info_requested",
  "approved",
  "rejected",
];

export function applicationHref(item: Pick<ApplicationListItem, "id" | "status">): string {
  return item.status === "draft"
    ? `/applicant/applications/${item.id}/edit`
    : `/applicant/applications/${item.id}`;
}

export function ApplicationList({ items }: { items: ApplicationListItem[] }) {
  const t = useTranslations("entities.application");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  return (
    <ul data-row="2" className="card-grid grid gap-5">
      {items.map((item, index) => {
        const due =
          item.decision_due_at && openStatuses.includes(item.status)
            ? t("list.decisionDue", { date: date.format(new Date(item.decision_due_at)) })
            : null;
        return (
          <li key={item.id} className="rise flex min-w-0" style={riseStyle(index)}>
            <article
              className={cn(surfaceClass, liftClass, "group relative flex w-full min-w-0 flex-col")}
            >
              <div className="flex flex-1 flex-col gap-5 p-5 @min-[40rem]:p-6">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-fg-muted">
                  <UpdatedMark value={item.status}>
                    <StatusBadge status={item.status} />
                  </UpdatedMark>
                  {item.number ? <span>{item.number}</span> : null}
                </div>
                <div className="flex flex-1 flex-wrap items-start justify-between gap-x-6 gap-y-2">
                  <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
                    <Link
                      href={applicationHref(item)}
                      className={cn(
                        coverLinkClass,
                        "font-serif text-xl leading-7 font-semibold break-words text-fg",
                      )}
                    >
                      {item.title ?? t("list.untitled")}
                    </Link>
                    {item.submitted_at ? (
                      <span className="text-sm text-fg-muted">
                        {t("list.submitted", { date: date.format(new Date(item.submitted_at)) })}
                      </span>
                    ) : null}
                  </div>
                  {item.requested_amount === null ? null : (
                    <p className="font-serif text-2xl leading-8 font-semibold text-fg">
                      {money.format(item.requested_amount)}
                    </p>
                  )}
                </div>
                {item.current_stage ? <StageProgress stage={item.current_stage} /> : null}
              </div>
              <div className="flex min-h-16 items-center justify-between gap-4 rounded-b-xl border-t border-line bg-page px-5 py-3 @min-[40rem]:px-6">
                <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                  <p
                    className={cn(
                      "break-words",
                      actionable.includes(item.status) ? "font-semibold text-fg-brand" : "text-fg",
                    )}
                  >
                    {t(`next.${item.status}`)}
                  </p>
                  {due ? <p className="text-fg-muted">{due}</p> : null}
                </div>
                <ArrowRight
                  aria-hidden="true"
                  className="size-6 shrink-0 text-fg-muted transition-[translate,color] duration-(--duration-lift) ease-out group-hover:translate-x-1 group-hover:text-fg-brand motion-reduce:group-hover:translate-x-0"
                />
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
