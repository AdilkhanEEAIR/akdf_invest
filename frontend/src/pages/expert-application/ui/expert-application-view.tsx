"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useApplication } from "@/entities/application";
import { DocumentList, useDocumentItems } from "@/entities/document";
import { useOwnOpinions, VerdictMark, type ExpertOpinion } from "@/entities/expert-opinion";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { OpinionForm } from "@/features/opinion-submit";
import { dayFormat } from "@/shared/lib";
import { QueryState } from "@/shared/ui";
import { ApplicationFormData, ApplicationPassport } from "@/widgets/application-card";
import { RuleResults } from "@/widgets/rule-results";

const heading = "text-lg font-semibold text-fg";

function Documents({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.expert-application");
  const documents = useDocumentItems(applicationId);
  return (
    <QueryState query={documents}>
      {({ items }) => {
        const filled = items.filter((item) => item.versions[0]);
        return filled.length === 0 ? (
          <p className="text-sm text-fg-muted">{t("noDocuments")}</p>
        ) : (
          <ul className="flex flex-col gap-5">
            {filled.map((item) => (
              <li key={item.id} className="flex flex-col gap-2">
                <p className="font-medium text-fg">{item.requirement.name}</p>
                <DocumentList documents={item.versions.slice(0, 1)} />
              </li>
            ))}
          </ul>
        );
      }}
    </QueryState>
  );
}

function OwnOpinion({ opinion }: { opinion: ExpertOpinion }) {
  const t = useTranslations("pages.expert-application");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const locale = useLocale();
  const day = dayFormat(locale);
  if (opinion.can_submit) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1 text-sm">
          <p className="font-semibold text-fg">{tExpertise(opinion.expertise)}</p>
          <p className={opinion.is_overdue ? "text-fg-danger" : "text-fg-muted"}>
            {t(opinion.is_overdue ? "overdue" : "due", { date: day(opinion.due_on) })}
          </p>
          {opinion.question ? (
            <p className="pt-1 break-words whitespace-pre-line text-fg">
              {opinion.requested_by_name
                ? t("asks", { name: opinion.requested_by_name, question: opinion.question })
                : opinion.question}
            </p>
          ) : null}
        </div>
        <OpinionForm opinion={opinion} />
      </div>
    );
  }
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5">
      <h2 className={heading}>{t("yourOpinion")}</h2>
      <p className="text-sm text-fg-muted">{tExpertise(opinion.expertise)}</p>
      {opinion.verdict ? (
        <>
          <VerdictMark verdict={opinion.verdict} />
          <p className="text-sm break-words whitespace-pre-line text-fg">{opinion.body}</p>
        </>
      ) : (
        <p className="text-sm text-fg">{t("closed")}</p>
      )}
    </article>
  );
}

export function ExpertApplicationView({ applicationId }: { applicationId: string }) {
  const t = useTranslations("pages.expert-application");
  const locale = useLocale();
  const application = useApplication(applicationId);
  const opinions = useOwnOpinions();
  const evaluation = useLatestEvaluation(applicationId, locale, false);
  const [now] = useState(() => new Date());
  return (
    <QueryState query={application} rows={8}>
      {(data) => (
        <div className="grid max-w-[70rem] gap-x-7 gap-y-8 @min-[80rem]:grid-cols-[minmax(0,1fr)_22.5rem] @min-[80rem]:grid-rows-[auto_1fr]">
          <div className="min-w-0 @min-[80rem]:col-span-2">
            <ApplicationPassport
              application={data}
              parent={{ label: t("back"), href: "/expert/queue" }}
              now={now}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-6 @min-[80rem]:col-start-2 @min-[80rem]:row-start-2">
            {opinions.data?.items
              .filter((item) => item.application_id === applicationId)
              .map((item) => (
                <OwnOpinion key={item.id} opinion={item} />
              ))}
          </div>
          <div className="flex min-w-0 flex-col gap-10 @min-[80rem]:col-start-1 @min-[80rem]:row-start-2">
            <section aria-labelledby="expert-form" className="flex flex-col gap-4">
              <h2 id="expert-form" className={heading}>
                {t("form")}
              </h2>
              <ApplicationFormData application={data} />
            </section>
            <section aria-labelledby="expert-documents" className="flex flex-col gap-4">
              <h2 id="expert-documents" className={heading}>
                {t("documents")}
              </h2>
              <Documents applicationId={applicationId} />
            </section>
            {evaluation.data ? (
              <section aria-labelledby="expert-rules" className="flex flex-col gap-4">
                <h2 id="expert-rules" className={heading}>
                  {t("rules")}
                </h2>
                <RuleResults evaluation={evaluation.data} dense />
              </section>
            ) : null}
          </div>
        </div>
      )}
    </QueryState>
  );
}
