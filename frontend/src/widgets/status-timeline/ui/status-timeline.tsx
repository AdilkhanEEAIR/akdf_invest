"use client";

import { useLocale, useTranslations } from "next-intl";
import { StatusBadge, useApplicationHistory } from "@/entities/application";
import { ErrorState, LoadingState } from "@/shared/ui";

export function StatusTimeline({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.status-timeline");
  const locale = useLocale();
  const history = useApplicationHistory(applicationId);
  const time = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section aria-labelledby="status-timeline-title" className="flex flex-col gap-3">
      <h2 id="status-timeline-title" className="text-lg font-semibold">
        {t("title")}
      </h2>
      {history.isPending ? <LoadingState rows={3} /> : null}
      {history.isError ? (
        <ErrorState
          error={history.error}
          onRetry={() => {
            void history.refetch();
          }}
        />
      ) : null}
      {history.data ? (
        <ol className="flex flex-col gap-3 border-l pl-4">
          {history.data.map((entry, index) => (
            <li key={`${entry.transition_code}-${String(index)}`} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={entry.to_status} />
                <time dateTime={entry.created_at} className="text-xs text-muted-foreground">
                  {time.format(new Date(entry.created_at))}
                </time>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(entry.actor_role === "system" ? "bySystem" : "byPerson")}
              </p>
              {entry.comment ? <p className="text-sm">{entry.comment}</p> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
