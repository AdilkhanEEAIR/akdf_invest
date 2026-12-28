"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import type { Application } from "@/entities/application";
import { Panel } from "@/shared/ui";
import { formatters } from "./format";

interface ApplicationSummaryProps {
  application: Application;
  heading?: "h2" | "h3";
}

export function ApplicationSummary({ application, heading = "h2" }: ApplicationSummaryProps) {
  const t = useTranslations("widgets.application-card.summary");
  const locale = useLocale();
  const format = formatters(locale);
  const id = useId();
  return (
    <div className="grid gap-4 @min-[64rem]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel id={`${id}-about`} title={t("description")} heading={heading}>
        <p className="leading-relaxed break-words whitespace-pre-line text-fg">
          {application.description ?? "—"}
        </p>
      </Panel>
      <Panel
        id={`${id}-goals`}
        title={t("goals")}
        heading={heading}
        bodyClassName="flex-1 justify-between"
      >
        <p className="leading-relaxed break-words whitespace-pre-line text-fg">
          {application.goals ?? "—"}
        </p>
        <p className="border-t border-line pt-4 text-sm text-fg">
          <span>
            {t("jobs")}:{" "}
            <span className="font-semibold tabular-nums">
              {format.number(application.new_jobs_count)}
            </span>
          </span>
        </p>
      </Panel>
    </div>
  );
}
