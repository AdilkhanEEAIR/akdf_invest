"use client";

import { useLocale, useTranslations } from "next-intl";
import { DeadlineBadge, StatusBadge, type ApplicationListItem } from "@/entities/application";
import { localizedName, useSectors } from "@/entities/reference";
import { OverallBadge } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";

interface ApplicationTableProps {
  items: ApplicationListItem[];
  page: number;
  pageSize: number;
  total: number;
  now: Date;
  onPage: (page: number) => void;
}

export function ApplicationTable({
  items,
  page,
  pageSize,
  total,
  now,
  onPage,
}: ApplicationTableProps) {
  const t = useTranslations("widgets.application-table");
  const locale = useLocale();
  const sectors = useSectors();
  const money = new Intl.NumberFormat(locale, {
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
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              {headers.map((header) => (
                <th key={header} scope="col" className="px-3 py-2 font-medium">
                  {t(`headers.${header}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t align-top">
                <td className="px-3 py-2">
                  <Link
                    href={`/analyst/applications/${item.id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {item.number ?? "—"}
                  </Link>
                  <p className="text-xs text-muted-foreground">{item.title ?? "—"}</p>
                </td>
                <td className="px-3 py-2">{item.organization_name ?? "—"}</td>
                <td className="px-3 py-2">
                  <StatusBadge status={item.status} />
                </td>
                <td className="px-3 py-2">{sectorName(item.sector_id)}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {item.requested_amount === null ? "—" : money.format(item.requested_amount)}
                </td>
                <td className="px-3 py-2">{item.assigned_analyst_name ?? "—"}</td>
                <td className="px-3 py-2">
                  <OverallBadge overall={item.rule_overall} />
                </td>
                <td className="px-3 py-2">
                  <DeadlineBadge dueAt={item.decision_due_at} now={now} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav aria-label={t("pagination")} className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{t("pageOf", { page, pages, total })}</span>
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
          </Button>
        </div>
      </nav>
    </div>
  );
}
