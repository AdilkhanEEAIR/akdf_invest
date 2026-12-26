"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMeetings, type Meeting } from "@/entities/meeting";
import { PlanMeetingButton } from "@/features/meeting-plan";
import { Link, useRouter } from "@/shared/i18n";
import { dateTimeFormat } from "@/shared/lib";
import { EmptyState, PageHeader, QueryState } from "@/shared/ui";
import { MeetingStatus, type MeetingRole } from "./meeting-status";

function MeetingRow({ meeting, role }: { meeting: Meeting; role: MeetingRole }) {
  const t = useTranslations("pages.board-meetings");
  const locale = useLocale();
  const moment = dateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" });
  return (
    <li className="flex flex-col gap-2 border-t border-line py-4 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between @min-[48rem]:gap-6">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={`/${role}/meetings/${meeting.id}`}
          className="w-fit rounded-sm font-semibold text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
        >
          {t("name", { number: meeting.number })}
        </Link>
        <p className="text-sm break-words text-fg-muted">
          {moment.format(new Date(meeting.held_at))} · {meeting.place}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-fg-muted">
        <span>{t("count", { count: meeting.items.length })}</span>
        <MeetingStatus status={meeting.status} />
      </div>
    </li>
  );
}

export function MeetingsView({ role }: { role: MeetingRole }) {
  const t = useTranslations("pages.board-meetings");
  const router = useRouter();
  const meetings = useMeetings();
  const plan =
    role === "analyst" ? (
      <PlanMeetingButton
        onSaved={(saved) => {
          router.push(`/analyst/meetings/${saved.id}`);
        }}
      />
    ) : undefined;
  return (
    <div className="flex max-w-[60rem] flex-col gap-8">
      <PageHeader title={t("title")} description={t("lead")} actions={plan} />
      <QueryState query={meetings}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState
              title={t("empty")}
              description={t(role === "analyst" ? "emptyAnalyst" : "emptyBoard")}
              illustration={null}
            />
          ) : (
            <>
              {(
                [
                  ["planned", items.filter((item) => item.status === "planned")],
                  ["past", items.filter((item) => item.status !== "planned")],
                ] as const
              ).map(([key, rows]) =>
                rows.length === 0 ? null : (
                  <section key={key} aria-labelledby={`meetings-${key}`}>
                    <h2 id={`meetings-${key}`} className="pb-3 text-lg font-semibold text-fg">
                      {t(key)}
                    </h2>
                    <ul className="flex flex-col border-b border-line">
                      {rows.map((meeting) => (
                        <MeetingRow key={meeting.id} meeting={meeting} role={role} />
                      ))}
                    </ul>
                  </section>
                ),
              )}
            </>
          )
        }
      </QueryState>
    </div>
  );
}
