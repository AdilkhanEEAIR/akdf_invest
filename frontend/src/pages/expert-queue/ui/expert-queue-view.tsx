"use client";

import { useLocale, useTranslations } from "next-intl";
import { useOwnOpinions, VerdictMark, type ExpertOpinion } from "@/entities/expert-opinion";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, dayFormat } from "@/shared/lib";
import {
  buttonVariants,
  coverLinkClass,
  EmptyState,
  liftClass,
  Mark,
  PageHeader,
  QueryState,
  riseStyle,
  surfaceClass,
  wellClass,
} from "@/shared/ui";

function OpinionCard({ opinion, index }: { opinion: ExpertOpinion; index: number }) {
  const t = useTranslations("pages.expert-queue");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const href = `/expert/applications/${opinion.application_id}`;
  const title = opinion.application_title ?? opinion.application_number ?? "";
  const waiting = opinion.can_submit;

  return (
    <li className="rise flex" style={riseStyle(index)}>
      <article className={cn(surfaceClass, liftClass, "relative flex w-full flex-col")}>
        <div className="flex flex-1 flex-col gap-5 p-5 @min-[40rem]:p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-col gap-1">
              <Link
                href={href}
                className={cn(
                  coverLinkClass,
                  "self-start font-serif text-xl leading-7 font-semibold break-words text-fg",
                )}
              >
                {title}
              </Link>
              <p className="text-sm text-fg-muted">
                {[opinion.application_number, tExpertise(opinion.expertise)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {opinion.verdict ? <VerdictMark verdict={opinion.verdict} /> : null}
            {waiting && opinion.is_overdue ? (
              <Mark tone="bad" state="attention">
                {t("late")}
              </Mark>
            ) : null}
          </div>
          {opinion.question ? (
            <div className={cn(wellClass, "mt-auto flex flex-col gap-1")}>
              <p className="text-sm text-fg-muted">
                {opinion.requested_by_name
                  ? t("asks", { name: opinion.requested_by_name })
                  : t("question")}
              </p>
              <p className="break-words text-fg">{opinion.question}</p>
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-line bg-page px-5 py-4 @min-[40rem]:px-6">
          <p
            className={cn(
              "text-sm font-medium",
              waiting && opinion.is_overdue ? "text-fg-danger" : "text-fg",
            )}
          >
            {waiting
              ? t(opinion.is_overdue ? "overdue" : "due", { date: day(opinion.due_on) })
              : opinion.submitted_at
                ? t("sent", { date: moment.format(new Date(opinion.submitted_at)) })
                : t("closed")}
          </p>
          <Link
            href={href}
            aria-label={t(waiting ? "answerTitle" : "openTitle", { title })}
            className={buttonVariants({
              variant: waiting ? "default" : "outline",
              className: "relative w-full @min-[30rem]:w-auto",
            })}
          >
            {t(waiting ? "answer" : "open")}
          </Link>
        </div>
      </article>
    </li>
  );
}

export function ExpertQueueView() {
  const t = useTranslations("pages.expert-queue");
  const opinions = useOwnOpinions();
  return (
    <div className="flex flex-col gap-8">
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
                  <section
                    key={key}
                    aria-labelledby={`opinions-${key}`}
                    className="flex flex-col gap-4"
                  >
                    <h2
                      id={`opinions-${key}`}
                      className="flex items-baseline gap-2.5 font-serif text-xl font-semibold text-fg"
                    >
                      {t(key)}
                    </h2>
                    <ul data-row="2" className="card-grid grid gap-5">
                      {rows.map((opinion, index) => (
                        <OpinionCard key={opinion.id} opinion={opinion} index={index} />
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
