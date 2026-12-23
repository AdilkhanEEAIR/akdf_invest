"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { formatters } from "./format";

interface ApplicationSummaryProps {
  application: Application;
  heading?: "h2" | "h3";
}

export function ApplicationSummary({
  application,
  heading: Heading = "h2",
}: ApplicationSummaryProps) {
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
      <div className="grid gap-x-8 gap-y-5 @min-[64rem]:grid-cols-2">
        <section className="flex flex-col gap-1.5">
          <Heading className="font-semibold text-fg">{t("description")}</Heading>
          <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
            {application.description ?? "—"}
          </p>
        </section>
        <section className="flex flex-col gap-1.5">
          <Heading className="font-semibold text-fg">{t("goals")}</Heading>
          <p className="text-sm leading-relaxed whitespace-pre-line text-fg">
            {application.goals ?? "—"}
          </p>
        </section>
      </div>
    </div>
  );
}
