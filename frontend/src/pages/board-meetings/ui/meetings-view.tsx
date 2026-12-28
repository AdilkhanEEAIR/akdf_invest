"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMeetings, type Meeting } from "@/entities/meeting";
import { PlanMeetingButton } from "@/features/meeting-plan";
import { Link, useRouter } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  coverLinkClass,
  DayLeaf,
  EmptyState,
  liftClass,
  PageHeader,
  QueryState,
  riseStyle,
  surfaceClass,
} from "@/shared/ui";
import { MeetingStatus, type MeetingRole } from "./meeting-status";

const SHOWN = 3;

function MeetingRow({
  meeting,
  role,
  index,
}: {
  meeting: Meeting;
  role: MeetingRole;
  index: number;
}) {
  const t = useTranslations("pages.board-meetings");
  const locale = useLocale();
  const moment = dateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" });
  return (
    <li className="rise flex" style={riseStyle(index)}>
      <article
        className={cn(
          surfaceClass,
          liftClass,
          "group relative flex w-full flex-col gap-5 p-5 @min-[40rem]:p-6",
        )}
      >
        <div className="flex items-start gap-4">
          <DayLeaf
            date={new Date(meeting.held_at)}
            tone={meeting.status === "planned" ? "brand" : "calm"}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Link
              href={`/${role}/meetings/${meeting.id}`}
              className={cn(
                coverLinkClass,
                "w-fit font-semibold transition-colors duration-(--duration-fast)",
                "text-lg text-fg group-hover:text-fg-brand",
              )}
            >
              {t("name", { number: meeting.number })}
            </Link>
            <p className="text-sm break-words text-fg-muted">
              {moment.format(new Date(meeting.held_at))} · {meeting.place}
            </p>
          </div>
          <MeetingStatus status={meeting.status} />
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-fg-muted">{t("count", { count: meeting.items.length })}</p>
          {meeting.items.length > 0 ? (
            <ol className="flex list-inside list-decimal flex-col gap-1 text-fg marker:text-fg-muted">
              {meeting.items.slice(0, SHOWN).map((item) => (
                <li key={item.application_id} className="truncate">
                  {item.title ?? item.number}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </article>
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
    <div className="flex max-w-[80rem] flex-col gap-8">
      <PageHeader title={t("title")} description={t("lead")} actions={plan} />
      <QueryState query={meetings}>
        {({ items }) => {
          return items.length === 0 ? (
            <EmptyState
              title={t("empty")}
              description={t(role === "analyst" ? "emptyAnalyst" : "emptyBoard")}
              illustration={null}
            />
          ) : (
            <>
              {(
                [
                  [
                    "planned",
                    items
                      .filter((item) => item.status === "planned")
                      .toSorted((first, second) => first.held_at.localeCompare(second.held_at)),
                  ],
                  ["past", items.filter((item) => item.status !== "planned")],
                ] as const
              ).map(([key, rows]) =>
                rows.length === 0 ? null : (
                  <section key={key} aria-labelledby={`meetings-${key}`}>
                    <h2 id={`meetings-${key}`} className="pb-3 text-lg font-semibold text-fg">
                      {t(key)}
                    </h2>
                    <ul className="grid gap-4 @min-[64rem]:grid-cols-2">
                      {rows.map((meeting, index) => (
                        <MeetingRow key={meeting.id} meeting={meeting} role={role} index={index} />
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
