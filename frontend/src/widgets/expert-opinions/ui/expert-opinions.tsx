"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Application } from "@/entities/application";
import { useApplicationOpinions, VerdictMark, type ExpertOpinion } from "@/entities/expert-opinion";
import { CancelOpinionButton, RequestOpinionButton } from "@/features/opinion-request";
import { dateTimeFormat, dayFormat } from "@/shared/lib";
import { QueryState } from "@/shared/ui";

const working = new Set(["in_review", "info_requested"]);

function OpinionRow({ opinion, canCancel }: { opinion: ExpertOpinion; canCancel: boolean }) {
  const t = useTranslations("widgets.expert-opinions");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  return (
    <li className="flex flex-col gap-2 border-t border-line py-3.5 text-sm first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <p className="min-w-0">
          <span className="font-semibold text-fg">{tExpertise(opinion.expertise)}</span>
          <span className="text-fg-muted"> · {opinion.assigned_to_name}</span>
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {opinion.verdict && opinion.submitted_at ? (
            <>
              <VerdictMark verdict={opinion.verdict} />
              <span className="text-fg-muted">{moment.format(new Date(opinion.submitted_at))}</span>
            </>
          ) : (
            <>
              <span
                className={opinion.is_overdue ? "font-semibold text-fg-danger" : "text-fg-muted"}
              >
                {t(opinion.is_overdue ? "overdue" : "due", { date: day(opinion.due_on) })}
              </span>
              {canCancel ? <CancelOpinionButton opinion={opinion} /> : null}
            </>
          )}
        </div>
      </div>
      {opinion.question ? (
        <p className="break-words text-fg-muted">{t("question", { text: opinion.question })}</p>
      ) : null}
      {opinion.body ? (
        <details open={opinion.verdict === "negative"}>
          <summary className="w-fit cursor-pointer rounded font-medium text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand">
            {t("text")}
          </summary>
          <p className="max-w-[44rem] pt-2 leading-relaxed break-words whitespace-pre-line text-fg">
            {opinion.body}
          </p>
        </details>
      ) : null}
    </li>
  );
}

export function OpinionList({
  opinions,
  canCancel = false,
}: {
  opinions: ExpertOpinion[];
  canCancel?: boolean;
}) {
  const t = useTranslations("widgets.expert-opinions");
  return (
    <ul aria-label={t("title")} className="flex flex-col border-y border-line">
      {opinions.map((opinion) => (
        <OpinionRow key={opinion.id} opinion={opinion} canCancel={canCancel} />
      ))}
    </ul>
  );
}

export function ExpertOpinions({ application }: { application: Application }) {
  const t = useTranslations("widgets.expert-opinions");
  const opinions = useApplicationOpinions(application.id);
  const open = working.has(application.status);
  if (!open && opinions.data?.items.length === 0) {
    return null;
  }
  return (
    <section id="expert-opinions" className="flex scroll-mt-24 flex-col gap-3">
      <h2 className="text-lg font-semibold text-fg">{t("title")}</h2>
      <QueryState query={opinions} rows={2}>
        {({ items }) => (
          <>
            {items.length > 0 ? (
              <OpinionList opinions={items} canCancel={open} />
            ) : (
              <p className="text-sm text-fg-muted">{t("empty")}</p>
            )}
            {open ? (
              <RequestOpinionButton
                applicationId={application.id}
                waiting={items
                  .filter((item) => item.status === "requested")
                  .map((item) => item.expertise)}
              />
            ) : null}
          </>
        )}
      </QueryState>
    </section>
  );
}
