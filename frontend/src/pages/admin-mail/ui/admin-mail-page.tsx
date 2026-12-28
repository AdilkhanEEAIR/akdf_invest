"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  mailStatuses,
  mailTemplates,
  useMailLog,
  type MailMessage,
  type MailStatus,
} from "@/entities/mail-message";
import { cn, dateTimeFormat, groupBy } from "@/shared/lib";
import {
  EmptyState,
  Mark,
  NativeSelect,
  PageHeader,
  Pager,
  Panel,
  QueryState,
  tileClass,
  Toolbar,
  ToolbarField,
  wellClass,
  type MarkTone,
} from "@/shared/ui";

const tones: Record<MailStatus, MarkTone> = {
  queued: "info",
  sent: "good",
  failed: "bad",
  off: "none",
};

function MailCard({ message }: { message: MailMessage }) {
  const t = useTranslations("pages.admin-mail");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });

  return (
    <li className={cn(tileClass, "flex flex-col gap-3 p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 font-semibold break-words text-fg">
          {t(`templates.${message.template}`)}
        </p>
        <Mark
          tone={tones[message.status]}
          state={message.status === "failed" ? "attention" : undefined}
        >
          {t(`statuses.${message.status}`)}
        </Mark>
      </div>
      {message.error ? (
        <p className={cn(wellClass, "px-4 py-3 text-sm break-words text-fg-danger")}>
          {t("error", { attempts: message.attempts, error: message.error })}
        </p>
      ) : null}
      <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
        <p className="min-w-0 break-all text-fg-muted">{message.address}</p>
        <time dateTime={message.created_at} className="font-medium text-fg">
          {time.format(new Date(message.created_at))}
        </time>
      </div>
    </li>
  );
}

export function AdminMailPage() {
  const t = useTranslations("pages.admin-mail");
  const [filters, setFilters] = useState({ status: "", template: "", page: 1 });
  const log = useMailLog(filters);
  const day = dateTimeFormat(useLocale(), { dateStyle: "long" });

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={log.data ? t(`modes.${log.data.mode}`) : undefined}
      />
      <Toolbar>
        <ToolbarField id="mail-status" label={t("filters.status")}>
          <NativeSelect
            id="mail-status"
            value={filters.status}
            onChange={(event) => {
              setFilters({ ...filters, status: event.target.value, page: 1 });
            }}
          >
            <option value="">{t("filters.anyStatus")}</option>
            {mailStatuses.map((status) => (
              <option key={status} value={status}>
                {t(`statuses.${status}`)}
              </option>
            ))}
          </NativeSelect>
        </ToolbarField>
        <ToolbarField
          id="mail-template"
          label={t("filters.template")}
          className="@min-[40rem]:w-72"
        >
          <NativeSelect
            id="mail-template"
            value={filters.template}
            onChange={(event) => {
              setFilters({ ...filters, template: event.target.value, page: 1 });
            }}
          >
            <option value="">{t("filters.anyTemplate")}</option>
            {mailTemplates.map((template) => (
              <option key={template} value={template}>
                {t(`templates.${template}`)}
              </option>
            ))}
          </NativeSelect>
        </ToolbarField>
      </Toolbar>
      <QueryState query={log} rows={8}>
        {(page) => {
          const pages = Math.max(Math.ceil(page.total / page.page_size), 1);
          return page.items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <>
              {groupBy(page.items, (message) => day.format(new Date(message.created_at))).map(
                ([title, messages], index) => (
                  <Panel
                    key={title}
                    id={`mail-day-${String(index)}`}
                    title={title}
                    count={messages.length}
                  >
                    <ul className="grid gap-4 @min-[56rem]:grid-cols-2 @min-[56rem]:[&>:last-child:nth-child(odd)]:col-span-2">
                      {messages.map((message) => (
                        <MailCard key={message.id} message={message} />
                      ))}
                    </ul>
                  </Panel>
                ),
              )}
              <Pager
                page={filters.page}
                pages={pages}
                labels={{
                  previous: t("previous"),
                  next: t("next"),
                  current: t("page", { page: filters.page, pages }),
                }}
                onChange={(next) => {
                  setFilters({ ...filters, page: next });
                }}
              />
            </>
          );
        }}
      </QueryState>
    </section>
  );
}
