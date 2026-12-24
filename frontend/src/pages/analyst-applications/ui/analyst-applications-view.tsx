"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useApplications } from "@/entities/application";
import { useCurrentSession } from "@/entities/session";
import {
  ANALYST_PAGE_SIZE,
  ApplicationFilters,
  hasFilters,
  readFilters,
  toApplicationQuery,
  writeFilters,
  type FilterValues,
} from "@/features/application-filters";
import { usePathname, useRouter } from "@/shared/i18n";
import { Button, EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ApplicationTable } from "@/widgets/application-table";

export function AnalystApplicationsView() {
  const t = useTranslations("pages.analyst-applications");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const session = useCurrentSession();
  const [now] = useState(() => new Date());
  const filters = readFilters(searchParams);
  const applications = useApplications(toApplicationQuery(filters, session.data?.user.id ?? null));
  const navigate = (values: FilterValues) => {
    const search = writeFilters(values);
    router.replace(search ? `${pathname}?${search}` : pathname);
  };
  const reset = (
    <Button
      type="button"
      variant="outline"
      onClick={() => {
        router.replace(pathname);
      }}
    >
      {t("reset")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-5">
      <ApplicationFilters key={filters.q} values={filters} onChange={navigate} />
      {applications.isPending ? <LoadingState rows={8} /> : null}
      {applications.isError ? (
        <ErrorState
          error={applications.error}
          onRetry={() => {
            void applications.refetch();
          }}
        />
      ) : null}
      {applications.data?.items.length === 0 ? (
        hasFilters(filters) ? (
          <EmptyState title={t("emptyFiltered")} illustration={null} action={reset} />
        ) : (
          <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />
        )
      ) : null}
      {applications.data && applications.data.items.length > 0 ? (
        <ApplicationTable
          items={applications.data.items}
          page={filters.page}
          pageSize={ANALYST_PAGE_SIZE}
          total={applications.data.total}
          now={now}
          onPage={(page) => {
            navigate({ ...filters, page });
          }}
        />
      ) : null}
    </div>
  );
}
