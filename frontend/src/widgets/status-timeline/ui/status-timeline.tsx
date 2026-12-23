"use client";

import { useLocale, useTranslations } from "next-intl";
import { StatusBadge, useApplicationHistory, type CurrentStage } from "@/entities/application";
import { ErrorState, LoadingState } from "@/shared/ui";
import { dateTimeFormat } from "@/shared/lib";

const actorRoles = ["system", "applicant", "analyst", "board", "admin"] as const;

function isActorRole(role: string): role is (typeof actorRoles)[number] {
  return actorRoles.some((item) => item === role);
}

export function StatusTimeline({
  applicationId,
  stage = null,
}: {
  applicationId: string;
  stage?: CurrentStage | null;
}) {
  const t = useTranslations("widgets.status-timeline");
  const locale = useLocale();
  const history = useApplicationHistory(applicationId);
  const time = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const actorLabel = (role: string) =>
    isActorRole(role) ? t(`actors.${role}`) : t("actors.system");

  return (
    <section
      aria-labelledby="status-timeline-title"
      className="flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs"
    >
      <h2 id="status-timeline-title" className="text-lg font-semibold text-fg">
        {t("title")}
      </h2>
      {stage ? (
        <p className="w-fit rounded-full bg-brand-subtle px-3 py-1 text-sm font-medium text-fg">
          {t("stage", { position: stage.position, total: stage.total, name: stage.name })}
        </p>
      ) : null}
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
        <ol className="flex flex-col">
          {history.data.map((entry, index) => {
            const last = index === history.data.length - 1;
            return (
              <li
                key={`${entry.transition_code}-${String(index)}`}
                data-current={last || undefined}
                className="relative flex gap-4 pb-5 last:pb-0"
              >
                <span aria-hidden="true" className="relative flex w-3 shrink-0 justify-center">
                  <span
                    className={
                      last
                        ? "mt-1.5 size-3 rounded-full bg-brand ring-4 ring-brand-soft"
                        : "mt-1.5 size-3 rounded-full border-2 border-line-brand bg-surface"
                    }
                  />
                  {last ? null : <span className="absolute top-5 bottom-[-0.25rem] w-px bg-line" />}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={entry.to_status} />
                    <time
                      dateTime={entry.created_at}
                      className="text-xs text-fg-muted tabular-nums"
                    >
                      {time.format(new Date(entry.created_at))}
                    </time>
                  </div>
                  <p className="text-xs text-fg-muted">{actorLabel(entry.actor_role)}</p>
                  {entry.comment ? <p className="text-sm text-fg">{entry.comment}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </section>
  );
}
