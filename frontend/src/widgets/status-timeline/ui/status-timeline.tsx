"use client";

import { useLocale, useTranslations } from "next-intl";
import { StatusBadge, useApplicationHistory } from "@/entities/application";
import { ErrorState, tileClass, LoadingState, Panel, riseStyle } from "@/shared/ui";
import { cn, dateTimeFormat } from "@/shared/lib";

const actorRoles = ["system", "applicant", "analyst", "board", "admin"] as const;

function isActorRole(role: string): role is (typeof actorRoles)[number] {
  return actorRoles.some((item) => item === role);
}

export function StatusTimeline({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.status-timeline");
  const locale = useLocale();
  const history = useApplicationHistory(applicationId);
  const time = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const actorLabel = (role: string) =>
    isActorRole(role) ? t(`actors.${role}`) : t("actors.system");

  return (
    <Panel id="status-timeline-title" title={t("title")}>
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
                className="rise relative flex gap-4 pb-4 last:pb-0"
                style={riseStyle(index)}
              >
                <span aria-hidden="true" className="relative flex w-3 shrink-0 justify-center">
                  <span
                    className={
                      last
                        ? "mt-4 size-3 rounded-full bg-brand ring-4 ring-brand-soft"
                        : "mt-4 size-3 rounded-full border-2 border-line-brand bg-surface"
                    }
                  />
                  {last ? null : <span className="absolute top-7 -bottom-4 w-0.5 bg-line" />}
                </span>
                <div className={cn(tileClass, "flex min-w-0 flex-1 flex-col gap-1.5 px-4 py-3")}>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <StatusBadge status={entry.to_status} />
                    <span className="flex flex-wrap gap-x-3 text-sm text-fg-muted">
                      <span>{actorLabel(entry.actor_role)}</span>
                      <time dateTime={entry.created_at}>
                        {time.format(new Date(entry.created_at))}
                      </time>
                    </span>
                  </div>
                  {entry.comment ? <p className="text-sm text-fg">{entry.comment}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
    </Panel>
  );
}
