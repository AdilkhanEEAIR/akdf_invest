"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  DeadlineBadge,
  openStatuses,
  StatusBadge,
  type ApplicationListItem,
} from "@/entities/application";
import { localizedName, useSectors } from "@/entities/reference";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { numberFormat } from "@/shared/lib";

interface ApplicationTableProps {
  items: ApplicationListItem[];
  page: number;
  pageSize: number;
  total: number;
  now: Date;
  cardHref?: string | null;
  onPage: (page: number) => void;
}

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
  const sectors = useSectors();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const sectorName = (id: string | null) => {
    const sector = sectors.data?.find((item) => item.id === id);
    return sector ? localizedName(sector, locale) : "—";
  };
  const headers = [
    "application",
    "company",
    "status",
    "sector",
    "amount",
    "analyst",
    "rules",
    "deadline",
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <div className="max-h-[min(70vh,48rem)] overflow-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-sunken text-xs text-fg-muted shadow-[0_1px_0_var(--border-default)]">
            <tr>
              {headers.map((header) => (
                <th
                  key={header}
                  scope="col"
                  className="px-4 py-3 font-semibold tracking-wide whitespace-nowrap uppercase"
                >
                  {t(`headers.${header}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr
                key={item.id}
                className="border-t border-line align-top transition-colors duration-(--duration-fast) hover:bg-brand-subtle"
              >
                <td className="px-4 py-3">
                  {cardHref === null ? (
                    <span className="font-semibold whitespace-nowrap tabular-nums">
                      {item.number ?? "—"}
                    </span>
                  ) : (
                    <Link
                      href={`${cardHref}/${item.id}`}
                      className="font-semibold whitespace-nowrap text-fg-brand tabular-nums underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
                    >
                      {item.number ?? "—"}
                    </Link>
                  )}
                  <p className="max-w-56 text-xs text-fg-muted">{item.title ?? "—"}</p>
                </td>
                <td className="px-4 py-3">{item.organization_name ?? "—"}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={item.status} />
                </td>
                <td className="px-4 py-3">{sectorName(item.sector_id)}</td>
                <td className="px-4 py-3 font-medium whitespace-nowrap tabular-nums">
                  {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
                </td>
                <td className="px-4 py-3">{item.assigned_analyst_name ?? "—"}</td>
                <td className="px-4 py-3">
                  <OverallBadge overall={item.rule_overall} />
                </td>
                <td className="px-4 py-3">
                  {openStatuses.includes(item.status) ? (
                    <DeadlineBadge dueAt={item.decision_due_at} now={now} />
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
