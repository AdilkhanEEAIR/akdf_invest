"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useApplication } from "@/entities/application";
import { DocumentList, useDocumentItems } from "@/entities/document";
import { useOwnOpinions, VerdictMark, type ExpertOpinion } from "@/entities/expert-opinion";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { OpinionForm } from "@/features/opinion-submit";
import { cn, dayFormat } from "@/shared/lib";
import { Panel, QueryState, surfaceClass, wellClass } from "@/shared/ui";
import { ApplicationFormData, ApplicationPassport } from "@/widgets/application-card";
import { RuleResults } from "@/widgets/rule-results";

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
          <ul className="grid gap-5 @min-[56rem]:grid-cols-2 @min-[56rem]:[&>:last-child:nth-child(odd)]:col-span-2">
            {filled.map((item) => (
              <li key={item.id} className="flex flex-col gap-2">
                <h3 className="font-semibold text-fg">{item.requirement.name}</h3>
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
      <div className="flex flex-col gap-5">
        <div className={cn(surfaceClass, "flex flex-col gap-3 p-5")}>
          <div className="flex flex-col gap-0.5">
            <p className="font-serif text-lg font-semibold text-fg">
              {tExpertise(opinion.expertise)}
            </p>
            <p
              className={cn(
                "text-sm font-medium",
                opinion.is_overdue ? "text-fg-danger" : "text-fg-muted",
              )}
            >
              {t(opinion.is_overdue ? "overdue" : "due", { date: day(opinion.due_on) })}
            </p>
          </div>
          {opinion.question ? (
            <p className={cn(wellClass, "text-sm break-words whitespace-pre-line text-fg")}>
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
    <Panel
      id={`opinion-${opinion.id}`}
      title={t("yourOpinion")}
      description={tExpertise(opinion.expertise)}
    >
      {opinion.verdict ? (
        <>
          <VerdictMark verdict={opinion.verdict} />
          <p className={cn(wellClass, "text-sm break-words whitespace-pre-line text-fg")}>
            {opinion.body}
          </p>
        </>
      ) : (
        <p className="text-sm text-fg">{t("closed")}</p>
      )}
    </Panel>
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
        <div className="grid gap-x-7 gap-y-8 @min-[80rem]:grid-cols-[minmax(0,1fr)_22.5rem] @min-[80rem]:grid-rows-[auto_1fr]">
          <div className="min-w-0 @min-[80rem]:col-span-2">
            <ApplicationPassport
              application={data}
              parent={{ label: t("back"), href: "/expert/queue" }}
              now={now}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-6 self-start @min-[80rem]:sticky @min-[80rem]:top-24 @min-[80rem]:col-start-2 @min-[80rem]:row-start-2">
            {opinions.data?.items
              .filter((item) => item.application_id === applicationId)
              .map((item) => (
                <OwnOpinion key={item.id} opinion={item} />
              ))}
          </div>
          <div className="flex min-w-0 flex-col gap-6 @min-[80rem]:col-start-1 @min-[80rem]:row-start-2">
            <ApplicationFormData application={data} />
            <Panel id="expert-documents" title={t("documents")}>
              <Documents applicationId={applicationId} />
            </Panel>
            {evaluation.data ? (
              <section aria-labelledby="expert-rules" className="flex flex-col gap-4">
                <h2 id="expert-rules" className="font-serif text-xl font-semibold text-fg">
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
