"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  deadlineOf,
  openStatuses,
  StatusBadge,
  type ApplicationListItem,
} from "@/entities/application";
import { SectorPhoto } from "@/entities/reference";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link, useRouter } from "@/shared/i18n";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import { Button, initialsOf } from "@/shared/ui";

interface ApplicationTableProps {
  items: ApplicationListItem[];
  page: number;
  pageSize: number;
  total: number;
  now: Date;
  cardHref?: string | null;
  onPage: (page: number) => void;
}

const headers = ["application", "status", "amount", "rules", "analyst", "deadline"] as const;
const divider =
  "@min-[64rem]:border-t @min-[64rem]:border-line @min-[64rem]:group-first:border-t-0";
const cell = "block @min-[64rem]:table-cell @min-[64rem]:px-4 @min-[64rem]:py-4";

export function ApplicationTable({
  items,
  page,
  pageSize,
  total,
  now,
  cardHref = "/analyst/applications",
  onPage,
}: ApplicationTableProps) {
  const t = useTranslations("widgets.application-table");
  const locale = useLocale();
  const router = useRouter();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const date = dateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const year = dateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const stageNote = (item: ApplicationListItem) => {
    const stage = item.current_stage;
    if (!stage) {
      return null;
    }
    let text = stage.name;
    if (stage.is_paused) {
      text = t("stagePaused", { name: stage.name });
    } else if (stage.due_at) {
      text = t(stage.is_overdue ? "stageOverdue" : "stageDue", {
        name: stage.name,
        date: date.format(new Date(stage.due_at)),
      });
    }
    return (
      <span
        className={cn(
          "text-xs",
          stage.is_overdue && !stage.is_paused ? "font-medium text-fg-danger" : "text-fg-muted",
        )}
      >
        {text}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <table className="block w-full border-separate border-spacing-0 text-left text-sm @min-[64rem]:table @min-[64rem]:rounded-2xl @min-[64rem]:border @min-[64rem]:border-line @min-[64rem]:bg-surface @min-[64rem]:shadow-sm">
        <thead className="hidden @min-[64rem]:table-header-group">
          <tr>
            {headers.map((header) => (
              <th
                key={header}
                scope="col"
                className={cn(
                  "sticky top-[calc(4rem+1px)] z-10 border-b border-line bg-surface px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-fg-muted uppercase first:rounded-tl-2xl first:pl-5 last:rounded-tr-2xl last:pr-5",
                  header === "amount" && "text-right",
                )}
              >
                {t(`headers.${header}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="flex flex-col gap-3 @min-[64rem]:table-row-group">
          {items.map((item) => {
            const draft = item.status === "draft" ? "/edit" : "";
            const href = cardHref === null ? null : `${cardHref}/${item.id}${draft}`;
            const open = openStatuses.includes(item.status);
            const dueAt = open ? item.decision_due_at : null;
            const overdue = dueAt !== null && deadlineOf(dueAt, now).state === "overdue";
            const title =
              item.title ?? item.number ?? (item.status === "draft" ? t("untitled") : "—");
            return (
              <tr
                key={item.id}
                className={cn(
                  "group grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface p-4 align-top shadow-sm transition-colors duration-(--duration-fast) @min-[64rem]:table-row @min-[64rem]:border-0 @min-[64rem]:bg-transparent @min-[64rem]:p-0 @min-[64rem]:shadow-none",
                  href !== null &&
                    "cursor-pointer hover:bg-brand-subtle @min-[64rem]:hover:bg-brand-subtle",
                )}
                onClick={(event) => {
                  const selecting = window.getSelection()?.toString();
                  if (
                    href !== null &&
                    !selecting &&
                    !(event.target instanceof Element && event.target.closest("a"))
                  ) {
                    router.push(href);
                  }
                }}
              >
                <td
                  className={cn(cell, divider, "col-start-1 row-start-1 min-w-0 @min-[64rem]:pl-5")}
                >
                  <div className="flex items-start gap-3.5">
                    <SectorPhoto sectorId={item.sector_id} />
                    <div className="min-w-0">
                      {href === null ? (
                        <span className="font-semibold break-words text-fg">{title}</span>
                      ) : (
                        <Link
                          href={href}
                          className="rounded font-semibold break-words text-fg underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) group-hover:text-fg-brand hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                        >
                          {title}
                        </Link>
                      )}
                      <p className="mt-0.5 text-xs break-words text-fg-muted">
                        {[item.number, item.organization_name].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
                  </div>
                </td>
                <td className={cn(cell, divider, "col-span-2 row-start-2")}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 @min-[64rem]:flex-col @min-[64rem]:items-start">
                    <StatusBadge status={item.status} />
                    {item.source === "walk_in" ? (
                      <span className="text-xs text-fg-muted">{t("walkIn")}</span>
                    ) : null}
                    {stageNote(item)}
                  </div>
                </td>
                <td
                  className={cn(
                    cell,
                    divider,
                    "col-start-2 row-start-1 text-right font-semibold whitespace-nowrap text-fg tabular-nums",
                  )}
                >
                  {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
                </td>
                <td className={cn(cell, divider, "hidden")}>
                  <OverallBadge overall={item.rule_overall} />
                  {item.rule_overall ? null : "—"}
                </td>
                <td className={cn(cell, divider, "hidden text-fg")}>
                  {item.assigned_analyst_name ? (
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-fg-brand"
                      >
                        {initialsOf(item.assigned_analyst_name)}
                      </span>
                      {item.assigned_analyst_name}
                    </span>
                  ) : open ? (
                    t("free")
                  ) : (
                    "—"
                  )}
                </td>
                <td
                  className={cn(
                    cell,
                    divider,
                    "col-span-2 row-start-3 whitespace-nowrap tabular-nums @min-[64rem]:pr-5",
                    overdue ? "font-medium text-fg-danger" : "text-fg-muted @min-[64rem]:text-fg",
                  )}
                >
                  {dueAt ? (
                    <>
                      <span className="@min-[64rem]:hidden">{t("decisionBy")} </span>
                      <time dateTime={dueAt} title={year.format(new Date(dueAt))}>
                        {date.format(new Date(dueAt))}
                      </time>
                    </>
                  ) : (
                    <span className="hidden @min-[64rem]:inline">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <nav aria-label={t("pagination")} className="flex items-center justify-between gap-2 text-sm">
        <span className="text-fg-muted tabular-nums">{t("pageOf", { page, pages, total })}</span>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => {
              onPage(page - 1);
            }}
          >
            <ChevronLeft aria-hidden="true" />
            {t("previous")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => {
              onPage(page + 1);
            }}
          >
            {t("next")}
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </nav>
    </div>
  );
}
