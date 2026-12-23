"use client";

import { ArrowLeft, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { applicationStatuses, useApplications } from "@/entities/application";
import { useOverview } from "@/entities/overview";
import { localizedName, useRegions, useSectors } from "@/entities/reference";
import { useRejectionReasons } from "@/entities/voting";
import { Link, usePathname, useRouter } from "@/shared/i18n";
import { dateTimeFormat } from "@/shared/lib";
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from "@/shared/ui";
import { ApplicationTable } from "@/widgets/application-table";
import {
  readConditions,
  readPage,
  STAFF_PAGE_SIZE,
  toStaffQuery,
  without,
  writeConditions,
  type Conditions,
} from "../model/conditions";

interface Chip {
  names: (keyof Conditions)[];
  label: string;
}

function useChips(conditions: Conditions): Chip[] {
  const t = useTranslations("pages.staff-applications.conditions");
  const tStatus = useTranslations("entities.application.status");
  const locale = useLocale();
  const sectors = useSectors();
  const regions = useRegions();
  const overview = useOverview(null);
  const reasons = useRejectionReasons(locale);
  const dates = dateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const chips: Chip[] = [];
  const add = (names: (keyof Conditions)[], label: string) => {
    chips.push({ names, label });
  };
  const period = (kind: "submitted" | "decided") => {
    const from = conditions[`${kind}_from`];
    const to = conditions[`${kind}_to`];
    if (from && to) {
      add(
        [`${kind}_from`, `${kind}_to`],
        t(kind, { from: dates.format(new Date(from)), to: dates.format(new Date(to)) }),
      );
    }
  };

  const status = applicationStatuses.find((item) => item === conditions.status);
  if (status) {
    add(["status"], tStatus(status));
  }
  if (conditions.stage) {
    const code = conditions.stage;
    const stage = overview.data?.funnel.find((item) => item.code === code);
    const title = stage?.title ?? "…";
    if (conditions.stage_overdue) {
      add(["stage", "stage_overdue"], t("overdueAt", { stage: title }));
    } else {
      add(["stage"], t("reached", { stage: title }));
    }
  } else if (conditions.stage_overdue) {
    add(["stage_overdue"], t("overdue"));
  }
  if (conditions.in_work) {
    add(["in_work"], t("inWork"));
  }
  if (conditions.unassigned) {
    add(["unassigned"], t("unassigned"));
  }
  if (conditions.assigned_analyst_id) {
    const analyst = overview.data?.workload.find(
      (item) => item.analyst_id === conditions.assigned_analyst_id,
    );
    add(["assigned_analyst_id"], t("analyst", { name: analyst?.name ?? "…" }));
  }
  if (conditions.region_id) {
    const region = regions.data?.find((item) => item.id === conditions.region_id);
    add(["region_id"], region ? localizedName(region, locale) : "…");
  }
  if (conditions.sector_id) {
    const sector = sectors.data?.find((item) => item.id === conditions.sector_id);
    add(["sector_id"], sector ? localizedName(sector, locale) : "…");
  }
  if (conditions.rejection_reason) {
    const reason = reasons.data?.find((item) => item.code === conditions.rejection_reason);
    add(["rejection_reason"], t("reason", { name: reason?.name ?? "…" }));
  }
  period("submitted");
  period("decided");
  return chips;
}

export function StaffApplicationsView({ role }: { role: "board" | "admin" }) {
  const t = useTranslations("pages.staff-applications");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [now] = useState(() => new Date());
  const conditions = readConditions(searchParams);
  const page = readPage(searchParams);
  const applications = useApplications(toStaffQuery(conditions, page));
  const chips = useChips(conditions);
  const navigate = (next: Conditions, nextPage = 1) => {
    const search = writeConditions(next, nextPage);
    router.replace(search ? `${pathname}?${search}` : pathname);
  };

  return (
    <section className="flex flex-col gap-6">
      <Link
        href={`/${role}/overview`}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <PageHeader title={t("title")} description={role === "board" ? t("boardNote") : undefined} />
      {chips.length > 0 ? (
        <ul aria-label={t("applied")} className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <li
              key={chip.names.join()}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-soft py-1 pr-1 pl-3 text-sm text-fg-brand"
            >
              {chip.label}
              <button
                type="button"
                aria-label={t("remove", { label: chip.label })}
                className="grid size-7 place-items-center rounded-full transition-colors duration-(--duration-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-line-brand"
                onClick={() => {
                  navigate(without(conditions, chip.names));
                }}
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {applications.isPending ? <LoadingState rows={6} /> : null}
      {applications.isError ? (
        <ErrorState
          error={applications.error}
          onRetry={() => {
            void applications.refetch();
          }}
        />
      ) : null}
      {applications.data?.items.length === 0 ? (
        <EmptyState
          title={t("empty")}
          action={
            chips.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  navigate({});
                }}
              >
                {t("reset")}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {applications.data && applications.data.items.length > 0 ? (
        <ApplicationTable
          items={applications.data.items}
          page={page}
          pageSize={STAFF_PAGE_SIZE}
          total={applications.data.total}
          now={now}
          cardHref={role === "board" ? "/board/applications" : null}
          onPage={(next) => {
            navigate(conditions, next);
          }}
        />
      ) : null}
    </section>
  );
}
