"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { formatters } from "./format";

export function ApplicationSummary({ application }: { application: Application }) {
  const t = useTranslations("widgets.application-card.summary");
  const locale = useLocale();
  const format = formatters(locale);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">
        {t("jobs")}:{" "}
        <span className="font-semibold text-fg tabular-nums">
          {format.number(application.new_jobs_count)}
        </span>
      </p>
      <div className="grid gap-4 @min-[64rem]:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
            {t("description")}
          </h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
            {application.description ?? "—"}
          </p>
        </section>
        <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
          <h2 className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
            {t("goals")}
          </h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
            {application.goals ?? "—"}
          </p>
        </section>
      </div>
    </div>
  );
}
