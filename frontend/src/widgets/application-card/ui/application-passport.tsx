"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  deadlineOf,
  openStatuses,
  StageProgress,
  StatusBadge,
  type Application,
} from "@/entities/application";
import { localizedName, useRegions, useSectorPhoto, useSectors } from "@/entities/reference";
import { cn } from "@/shared/lib";
import { Breadcrumbs, RecordHeader, surfaceClass, UpdatedMark } from "@/shared/ui";
import { formatters, snapshotText } from "./format";

interface ApplicationPassportProps {
  application: Application;
  parent: { label: string; href: string };
  now: Date;
  assignment?: string;
  note?: string | undefined;
  path?: ReactNode;
  actions?: ReactNode;
}

function percentOf(part: number | null, total: number | null): number | null {
  return part === null || !total ? null : Math.round((part / total) * 1000) / 10;
}

export function ApplicationPassport({
  application,
  parent,
  now,
  assignment,
  note,
  path,
  actions,
}: ApplicationPassportProps) {
  const t = useTranslations("widgets.application-card.passport");
  const locale = useLocale();
  const sectors = useSectors();
  const regions = useRegions();
  const photo = useSectorPhoto(application.sector_id);
  const format = formatters(locale);
  const sector = sectors.data?.find((item) => item.id === application.sector_id);
  const region = regions.data?.find((item) => item.id === application.project_region_id);
  const company = application.company_snapshot
    ? snapshotText(application.company_snapshot, "legal_name")
    : null;
  const about = [
    company,
    sector ? localizedName(sector, locale) : null,
    region ? localizedName(region, locale) : null,
  ].filter((item) => item !== null);
  const total = application.total_project_cost;
  const share = percentOf(application.requested_amount, total);
  const own = percentOf(application.own_contribution, total);
  const term = application.investment_term_months;
  const figures = [
    ["requested", format.money(application.requested_amount)],
    ["cost", format.money(total)],
    ["share", share === null ? "—" : `${format.number(share)}%`],
    ["own", own === null ? "—" : `${format.number(own)}%`],
    ["term", term === null ? "—" : t("months", { count: term })],
  ] as const;
  const filled = application.requested_amount !== null || total !== null;
  const number = application.number ?? t("draft");
  const dueAt = openStatuses.includes(application.status) ? application.decision_due_at : null;
  const overdue = dueAt !== null && deadlineOf(dueAt, now).state === "overdue";

  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        breadcrumbs={<Breadcrumbs items={[parent]} current={number} />}
        title={application.title ?? t("untitled")}
        description={about.length > 0 ? about.join(" · ") : undefined}
        photo={photo}
        meta={
          <>
            <UpdatedMark value={application.status}>
              <StatusBadge status={application.status} />
            </UpdatedMark>
            {application.number ? (
              <span className="@min-[40rem]:hidden">{application.number}</span>
            ) : null}
            {application.submitted_at ? (
              <span>{t("submitted", { date: format.short(application.submitted_at) })}</span>
            ) : null}
            {dueAt ? (
              <span
                className={cn(
                  "font-medium",
                  overdue ? "text-fg-on-inverse-danger" : "text-fg-on-inverse",
                )}
              >
                {t(overdue ? "decisionOverdue" : "decisionDue", { date: format.short(dueAt) })}
              </span>
            ) : null}
            {assignment ? <span>{assignment}</span> : null}
          </>
        }
        actions={actions}
        figuresLabel={t("figures")}
        figures={filled ? figures.map(([key, value]) => ({ key, label: t(key), value })) : []}
      >
        {note ? <p className="max-w-2xl">{note}</p> : null}
      </RecordHeader>
      {path ??
        (application.current_stage ? (
          <div className={cn(surfaceClass, "p-5")}>
            <StageProgress stage={application.current_stage} />
          </div>
        ) : null)}
    </div>
  );
}
