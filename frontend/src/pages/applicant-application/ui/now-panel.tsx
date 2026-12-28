"use client";

import { useLocale, useTranslations } from "next-intl";
import { deadlineOf, openStatuses, type Application } from "@/entities/application";
import { WithdrawApplication } from "@/features/application-withdraw";
import { ApplicantInfoResponse } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Button, Panel, StateGlyph, wellClass } from "@/shared/ui";

export function NowPanel({ application, now }: { application: Application; now: Date }) {
  const t = useTranslations("pages.applicant-application");
  const tNext = useTranslations("entities.application.next");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "long" });
  const { status } = application;
  const open = openStatuses.includes(status);
  const dueAt = open ? application.decision_due_at : null;
  const overdue = dueAt !== null && deadlineOf(dueAt, now).state === "overdue";
  const decided = status === "approved" || status === "rejected";

  return (
    <Panel
      id="now-title"
      title={
        status === "info_requested" ? (
          <span className="flex items-center gap-2.5">
            <StateGlyph tone="warning" state="attention" className="size-6" />
            {t("now")}
          </span>
        ) : (
          t("now")
        )
      }
      {...(status === "info_requested" ? { className: "border-highlight" } : {})}
    >
      <div className="flex flex-col gap-2">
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
          <p
            className={cn(
              wellClass,
              "mt-1 font-serif text-lg leading-7 font-semibold",
              overdue ? "text-fg-danger" : "text-fg",
            )}
          >
            {t(overdue ? "decisionOverdue" : "decisionDue", {
              date: date.format(new Date(dueAt)),
            })}
          </p>
        ) : null}
      </div>
      {status === "draft" ? (
        <Button asChild className="@min-[40rem]:self-start @min-[72rem]:self-stretch">
          <Link href={`/applicant/applications/${application.id}/edit`}>{tNext("draft")}</Link>
        </Button>
      ) : null}
      {status === "info_requested" ? (
        <ApplicantInfoResponse applicationId={application.id} />
      ) : null}
      {open ? <WithdrawApplication application={application} /> : null}
    </Panel>
  );
}
