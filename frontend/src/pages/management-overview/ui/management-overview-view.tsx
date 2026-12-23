"use client";

import { Download } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { overviewExportUrl, useOverview } from "@/entities/overview";
import { usePathname, useRouter } from "@/shared/i18n";
import { buttonVariants, ErrorState, LoadingState, PageHeader } from "@/shared/ui";
import {
  ManagementOverview,
  PeriodPicker,
  readPeriod,
  writePeriod,
} from "@/widgets/management-overview";

export function ManagementOverviewView({ role }: { role: "board" | "admin" }) {
  const t = useTranslations("pages.management-overview");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [today] = useState(() => new Date());
  const choice = readPeriod(searchParams, today);
  const overview = useOverview(choice.period);

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <a
            href={overviewExportUrl(choice.period, locale)}
            className={buttonVariants({ variant: "outline" })}
            download
          >
            <Download aria-hidden="true" />
            {t("export")}
          </a>
        }
      />
      <PeriodPicker
        choice={choice}
        today={today}
        onChange={(next) => {
          router.replace(`${pathname}?${writePeriod(next)}`);
        }}
      />
      {overview.isPending ? <LoadingState rows={8} /> : null}
      {overview.isError ? (
        <ErrorState
          error={overview.error}
          onRetry={() => {
            void overview.refetch();
          }}
        />
      ) : null}
      {overview.data ? (
        <ManagementOverview data={overview.data} listHref={`/${role}/applications`} />
      ) : null}
    </section>
  );
}
