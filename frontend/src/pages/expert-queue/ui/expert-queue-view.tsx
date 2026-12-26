"use client";

import { useLocale, useTranslations } from "next-intl";
import { useOwnOpinions, VerdictMark, type ExpertOpinion } from "@/entities/expert-opinion";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, dayFormat } from "@/shared/lib";
import { EmptyState, PageHeader, QueryState } from "@/shared/ui";

function OpinionRow({ opinion }: { opinion: ExpertOpinion }) {
  const t = useTranslations("pages.expert-queue");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  return (
    <li className="flex flex-col gap-2 border-t border-line py-4 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between @min-[48rem]:gap-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={`/expert/applications/${opinion.application_id}`}
          className="w-fit max-w-full rounded-sm font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
        >
          {opinion.application_title ?? opinion.application_number}
        </Link>
        <p className="text-sm text-fg-muted">
          {[opinion.application_number, tExpertise(opinion.expertise)].filter(Boolean).join(" · ")}
        </p>
        {opinion.question ? (
          <p className="text-sm break-words text-fg">{opinion.question}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {opinion.verdict && opinion.submitted_at ? (
          <>
            <VerdictMark verdict={opinion.verdict} />
            <span className="text-fg-muted">{moment.format(new Date(opinion.submitted_at))}</span>
          </>
        ) : (
          <span
            className={cn(opinion.is_overdue ? "font-semibold text-fg-danger" : "text-fg-muted")}
          >
            {opinion.can_submit
              ? t(opinion.is_overdue ? "overdue" : "due", { date: day(opinion.due_on) })
              : t("closed")}
          </span>
        )}
      </div>
    </li>
  );
}

export function ExpertQueueView() {
  const t = useTranslations("pages.expert-queue");
  const opinions = useOwnOpinions();
  return (
    <div className="flex max-w-[60rem] flex-col gap-8">
      <PageHeader title={t("title")} description={t("lead")} />
      <QueryState query={opinions}>
        {({ items }) => {
          const waiting = items.filter((item) => item.can_submit);
          const done = items.filter((item) => !item.can_submit);
          return items.length === 0 ? (
            <EmptyState title={t("empty")} description={t("emptyHint")} illustration={null} />
          ) : (
            <>
              {(
                [
                  ["waiting", waiting],
                  ["done", done],
                ] as const
              ).map(([key, rows]) =>
                rows.length === 0 ? null : (
                  <section key={key} aria-labelledby={`opinions-${key}`}>
                    <h2 id={`opinions-${key}`} className="pb-3 text-lg font-semibold text-fg">
                      {t(key)}
                    </h2>
                    <ul className="flex flex-col border-b border-line">
                      {rows.map((opinion) => (
                        <OpinionRow key={opinion.id} opinion={opinion} />
                      ))}
                    </ul>
                  </section>
                ),
              )}
            </>
          );
        }}
      </QueryState>
    </div>
  );
}
