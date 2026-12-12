"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";

export function SubmittedNotice({ application }: { application: Application }) {
  const t = useTranslations("features.application-wizard.submitted");
  const locale = useLocale();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "long" });

  return (
    <section
      role="status"
      className="flex flex-col items-start gap-3 rounded-lg border border-emerald-600/40 bg-emerald-50 p-6 text-emerald-950"
    >
      <h2 className="text-lg font-semibold">{t("title", { number: application.number ?? "—" })}</h2>
      {application.decision_due_at ? (
        <p>{t("dueDate", { date: date.format(new Date(application.decision_due_at)) })}</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={`/applicant/applications/${application.id}`}>{t("toCard")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/applicant">{t("toList")}</Link>
        </Button>
      </div>
    </section>
  );
}
