"use client";

import { useLocale, useTranslations } from "next-intl";
import { deadlineOf, openStatuses, type Application } from "@/entities/application";
import { WithdrawApplication } from "@/features/application-withdraw";
import { ApplicantInfoResponse } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Button } from "@/shared/ui";

export function NowPanel({ application, now }: { application: Application; now: Date }) {
  const t = useTranslations("pages.applicant-application");
  const tNext = useTranslations("entities.application.next");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const { status } = application;
  const open = openStatuses.includes(status);
  const dueAt = open ? application.decision_due_at : null;
  const overdue = dueAt !== null && deadlineOf(dueAt, now).state === "overdue";
  const decided = status === "approved" || status === "rejected";

  return (
    <section
      aria-labelledby="now-title"
      className={cn(
        "flex flex-col gap-4 rounded-2xl border p-5",
        status === "info_requested"
          ? "border-highlight/60 bg-warning-soft"
          : "border-line bg-surface",
      )}
    >
      <h2 id="now-title" className="text-lg font-semibold text-fg">
        {t("now")}
      </h2>
      <div className="flex flex-col gap-1.5 text-sm">
        {decided ? (
          <a
            href="#decision-title"
            className="self-start font-medium text-fg-brand underline underline-offset-4"
          >
            {tNext(status)}
          </a>
        ) : (
          <p className="text-fg">{status === "draft" ? t("draftHint") : tNext(status)}</p>
        )}
        {dueAt ? (
          <p className={overdue ? "font-medium text-fg-danger" : "text-fg-muted"}>
            {t(overdue ? "decisionOverdue" : "decisionDue", {
              date: date.format(new Date(dueAt)),
            })}
          </p>
        ) : null}
      </div>
      {status === "draft" ? (
        <Button asChild className="@min-[40rem]:self-start @min-[78rem]:self-stretch">
          <Link href={`/applicant/applications/${application.id}/edit`}>{tNext("draft")}</Link>
        </Button>
      ) : null}
      {status === "info_requested" ? (
        <ApplicantInfoResponse applicationId={application.id} />
      ) : null}
      {open ? <WithdrawApplication application={application} /> : null}
    </section>
  );
}
