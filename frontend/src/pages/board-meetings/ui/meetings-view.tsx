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

function MeetingRow({
  meeting,
  role,
  index,
  next,
}: {
  meeting: Meeting;
  role: MeetingRole;
  index: number;
  next: boolean;
}) {
  const t = useTranslations("pages.board-meetings");
  const locale = useLocale();
  const moment = dateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" });
  return (
    <li className={cn("rise flex", next && "@min-[64rem]:col-span-2")} style={riseStyle(index)}>
      <article
        className={cn(
          surfaceClass,
          liftClass,
          "group relative flex w-full flex-col gap-5 p-5 @min-[40rem]:p-6",
          next && "border-transparent bg-inverse text-fg-on-inverse",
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
                next
                  ? "font-serif text-2xl focus-visible:after:outline-fg-on-inverse"
                  : "text-lg text-fg group-hover:text-fg-brand",
              )}
            >
              {t("name", { number: meeting.number })}
            </Link>
            <p
              className={cn(
                "text-sm break-words",
                next ? "text-fg-on-inverse-muted" : "text-fg-muted",
              )}
            >
              {moment.format(new Date(meeting.held_at))} · {meeting.place}
            </p>
          </div>
          <MeetingStatus status={meeting.status} />
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <p className={next ? "text-fg-on-inverse-muted" : "text-fg-muted"}>
            {t("count", { count: meeting.items.length })}
          </p>
          {next && meeting.items.length > 0 ? (
            <ol className="grid gap-2 @min-[40rem]:grid-cols-2">
              {meeting.items.map((item, position) => (
                <li
                  key={item.application_id}
                  className="flex items-center gap-3 rounded-xl px-4 py-3 ring-1 ring-fg-on-inverse/25"
                >
                  <span aria-hidden="true" className="font-semibold tabular-nums">
                    {position + 1}
                  </span>
                  <span className="min-w-0 break-words">{item.title ?? item.number}</span>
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
          const nearest = items
            .filter((item) => item.status === "planned")
            .toSorted((first, second) => first.held_at.localeCompare(second.held_at))[0];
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
                  ["planned", items.filter((item) => item.status === "planned")],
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
                        <MeetingRow
                          key={meeting.id}
                          meeting={meeting}
                          role={role}
                          index={index}
                          next={meeting === nearest}
                        />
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
