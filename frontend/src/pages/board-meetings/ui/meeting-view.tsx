"use client";

import { Download, ListOrdered } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { StatusBadge } from "@/entities/application";
import {
  extractUrl,
  meetingFileUrl,
  useMeeting,
  type Meeting,
  type MeetingItem,
} from "@/entities/meeting";
import { FinishMeetingButtons, PlanMeetingButton } from "@/features/meeting-plan";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import {
  Breadcrumbs,
  buttonVariants,
  insetClass,
  Mark,
  Panel,
  QueryState,
  RecordHeader,
} from "@/shared/ui";
import { MeetingStatus, type MeetingRole } from "./meeting-status";

const resultTones = {
  approved: "good",
  rejected: "bad",
  returned: "warning",
  no_quorum: "warning",
  withdrawn: "none",
} as const;

function AgendaItem({
  item,
  meeting,
  role,
}: {
  item: MeetingItem;
  meeting: Meeting;
  role: MeetingRole;
}) {
  const t = useTranslations("pages.board-meetings");
  const tVoting = useTranslations("widgets.voting-panel.results");
  const locale = useLocale();
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const held = meeting.status === "held";
  return (
    <li className={cn(insetClass, "flex flex-col gap-3")}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
          <Link
            href={`/${role}/applications/${item.application_id}`}
            className="w-fit max-w-full rounded-sm font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
          >
            {item.title ?? item.number}
          </Link>
          <p className="text-sm break-words text-fg-muted">
            {[
              item.number,
              item.organization_name,
              item.requested_amount === null ? null : money.format(item.requested_amount),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {item.speaker_name ? (
            <p className="text-sm text-fg">{t("speaker", { name: item.speaker_name })}</p>
          ) : null}
        </div>
        {item.result ? (
          <Mark tone={resultTones[item.result]}>{tVoting(item.result)}</Mark>
        ) : (
          <StatusBadge status={item.status} />
        )}
      </div>
      {item.votes ? <p className="text-sm text-fg">{t("votes", item.votes)}</p> : null}
      {held ? (
        <a
          href={extractUrl(meeting.id, item.application_id, locale)}
          className="flex w-fit items-center gap-1.5 rounded text-sm font-semibold text-fg-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
        >
          <Download aria-hidden="true" className="size-4" />
          {t("extract", { number: item.number ?? "" })}
        </a>
      ) : null}
    </li>
  );
}

export function MeetingView({ meetingId, role }: { meetingId: string; role: MeetingRole }) {
  const t = useTranslations("pages.board-meetings");
  const locale = useLocale();
  const meeting = useMeeting(meetingId);
  const moment = dateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" });
  const fileClass = buttonVariants({ variant: "outline", className: "w-full" });
  return (
    <QueryState query={meeting} rows={6}>
      {(data) => {
        const name = t("name", { number: data.number });
        return (
          <div className="grid max-w-[80rem] gap-x-6 gap-y-6 @min-[78rem]:grid-cols-[minmax(0,1fr)_17.5rem]">
            <div className="min-w-0 @min-[78rem]:col-span-2">
              <RecordHeader
                breadcrumbs={
                  <Breadcrumbs
                    items={[{ label: t("title"), href: `/${role}/meetings` }]}
                    current={name}
                  />
                }
                title={name}
                description={`${moment.format(new Date(data.held_at))} · ${data.place}`}
                meta={<MeetingStatus status={data.status} />}
              />
            </div>
            <Panel
              id="agenda-title"
              title={t("agenda")}
              icon={ListOrdered}
              count={data.items.length}
              className="self-start"
            >
              <ol className="flex flex-col gap-3">
                {data.items.map((item) => (
                  <AgendaItem key={item.application_id} item={item} meeting={data} role={role} />
                ))}
              </ol>
            </Panel>
            {data.status === "cancelled" ? null : (
              <aside
                aria-label={t("files")}
                className="flex flex-col gap-3 self-start rounded-2xl border border-line bg-surface p-5 shadow-sm"
              >
                <h2 className="text-lg font-semibold text-fg">{t("files")}</h2>
                <a href={meetingFileUrl(data.id, "agenda", locale)} className={fileClass}>
                  {t("agendaFile")}
                </a>
                {data.status === "held" ? (
                  <a href={meetingFileUrl(data.id, "protocol", locale)} className={fileClass}>
                    {t("protocolFile")}
                  </a>
                ) : null}
                {role === "analyst" && data.status === "planned" ? (
                  <div className="flex flex-col gap-3 border-t border-line pt-4 [&_[data-slot=button]]:w-full">
                    <PlanMeetingButton meeting={data} />
                    <FinishMeetingButtons meeting={data} />
                  </div>
                ) : null}
              </aside>
            )}
          </div>
        );
      }}
    </QueryState>
  );
}
