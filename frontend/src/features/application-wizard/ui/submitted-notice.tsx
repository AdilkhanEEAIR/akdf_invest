"use client";

import { CircleCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { dateTimeFormat } from "@/shared/lib";

interface SubmittedNoticeProps {
  application: Application;
  area: "applicant" | "analyst";
}

export function SubmittedNotice({ application, area }: SubmittedNoticeProps) {
  const t = useTranslations("features.application-wizard.submitted");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "long" });

  return (
    <section
      role="status"
      className="flex flex-col items-start gap-4 rounded-2xl bg-success-soft p-8 text-fg-success"
    >
      <CircleCheck aria-hidden="true" className="size-10" />
      <h2 className="text-2xl font-semibold tracking-tight">
        {t("title", { number: application.number ?? "—" })}
      </h2>
      {application.decision_due_at ? (
        <p>{t("dueDate", { date: date.format(new Date(application.decision_due_at)) })}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={`/${area}/applications/${application.id}`}>{t("toCard")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={area === "analyst" ? "/analyst/applications" : "/applicant"}>
            {t("toList")}
          </Link>
        </Button>
      </div>
    </section>
  );
}
