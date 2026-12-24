"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePipeline } from "@/entities/application";
import { Link, usePathname, useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { PageHeader } from "@/shared/ui";
import { ApplicationPipeline } from "@/widgets/application-pipeline";

export function AnalystPipelineView() {
  const t = useTranslations("pages.analyst-pipeline");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const mine = searchParams?.get("mine") === "1";
  const [now] = useState(() => new Date());
  const pipeline = usePipeline(mine);
  const items = pipeline.data?.columns.flatMap((column) => column.items) ?? [];
  const overdue = items.filter((item) => item.current_stage?.is_overdue).length;
  const show = (own: boolean) => {
    router.replace(own ? `${pathname}?mine=1` : pathname);
  };

  return (
    <>
      <PageHeader
        title={t("title")}
        description={
          items.length > 0 ? (
            <>
              {t("inWork", { count: items.length })},{" "}
              {overdue > 0 ? (
                <Link
                  href={`/analyst/applications?stage_overdue=1${mine ? "&mine=1" : ""}`}
                  className="rounded font-medium text-fg-danger underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                >
                  {t("overdue", { count: overdue })}
                </Link>
              ) : (
                t("calm")
              )}
            </>
          ) : undefined
        }
        actions={
          <div
            role="group"
            aria-label={t("scope")}
            className="inline-flex rounded-full border border-line-field bg-surface p-0.5"
          >
            {([false, true] as const).map((own) => (
              <button
                key={String(own)}
                type="button"
                aria-pressed={mine === own}
                onClick={() => {
                  show(own);
                }}
                className={cn(
                  "min-h-8 rounded-full px-4 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
                  mine === own ? "bg-brand text-fg-on-brand" : "text-fg hover:text-fg-brand",
                )}
              >
                {t(own ? "mine" : "all")}
              </button>
            ))}
          </div>
        }
      />
      <ApplicationPipeline
        mine={mine}
        now={now}
        onShowAll={() => {
          show(false);
        }}
      />
    </>
  );
}
