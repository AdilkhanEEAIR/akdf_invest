"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import { UpdatedMark } from "@/shared/ui";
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
    <ul className="flex flex-col border-b border-line">
      {items.map((item) => {
        const due =
          item.decision_due_at && openStatuses.includes(item.status)
            ? t("list.decisionDue", { date: date.format(new Date(item.decision_due_at)) })
            : null;
        return (
          <li
            key={item.id}
            className="group relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 border-t border-line py-4 @min-[48rem]:grid-cols-[minmax(0,1fr)_10rem_14rem_1.25rem] @min-[48rem]:gap-x-6"
          >
            <Link
              href={applicationHref(item)}
              className="font-semibold break-words text-fg transition-colors duration-(--duration-fast) group-hover:text-fg-brand after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-line-brand"
            >
              {item.title ?? t("list.untitled")}
            </Link>
            <div className="text-right @min-[48rem]:row-span-3">
              {item.requested_amount === null ? null : (
                <p className="font-semibold text-fg tabular-nums">
                  {money.format(item.requested_amount)}
                </p>
              )}
              {due ? (
                <p className="mt-1 hidden text-sm text-fg-muted @min-[48rem]:block">{due}</p>
              ) : null}
            </div>
            <div className="order-1 col-span-2 empty:hidden @min-[48rem]:order-none @min-[48rem]:empty:block @min-[48rem]:col-span-1 @min-[48rem]:row-span-3">
              {item.current_stage ? <StageProgress stage={item.current_stage} /> : null}
            </div>
            <ChevronRight
              aria-hidden="true"
              className="hidden size-5 self-center text-fg-muted transition-colors duration-(--duration-fast) group-hover:text-fg-brand @min-[48rem]:row-span-3 @min-[48rem]:block"
            />
            <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted @min-[48rem]:col-span-1 @min-[48rem]:col-start-1">
              <UpdatedMark value={item.status}>
                <StatusBadge status={item.status} />
              </UpdatedMark>
              {item.number ? <span>{item.number}</span> : null}
              {item.submitted_at ? (
                <span>
                  {t("list.submitted", { date: date.format(new Date(item.submitted_at)) })}
                </span>
              ) : null}
              {due ? <span className="@min-[48rem]:hidden">{due}</span> : null}
            </div>
            <p
              className={cn(
                "order-2 col-span-2 text-sm @min-[48rem]:order-none @min-[48rem]:col-span-1 @min-[48rem]:col-start-1",
                actionable.includes(item.status) ? "font-medium text-fg-brand" : "text-fg-muted",
              )}
            >
              {t(`next.${item.status}`)}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
