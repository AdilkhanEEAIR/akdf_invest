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
import { dateTimeFormat } from "@/shared/lib";
import {
  EmptyState,
  Mark,
  NativeSelect,
  PageHeader,
  Pager,
  QueryState,
  type MarkTone,
} from "@/shared/ui";

const tones: Record<MailStatus, MarkTone> = {
  queued: "info",
  sent: "good",
  failed: "bad",
  off: "none",
};

function MailRow({ message }: { message: MailMessage }) {
  const t = useTranslations("pages.admin-mail");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <li className="flex flex-col gap-2 border-t border-line py-3.5 @min-[48rem]:flex-row @min-[48rem]:items-start @min-[48rem]:justify-between">
      <div className="min-w-0">
        <p className="font-semibold text-fg">{t(`templates.${message.template}`)}</p>
        <p className="text-sm break-all text-fg-muted">{message.address}</p>
      </div>
      <div className="flex flex-col gap-1 @min-[48rem]:items-end">
        <div className="flex flex-wrap items-center gap-2">
          <time dateTime={message.created_at} className="text-sm text-fg-muted tabular-nums">
            {time.format(new Date(message.created_at))}
          </time>
          <Mark tone={tones[message.status]}>{t(`statuses.${message.status}`)}</Mark>
        </div>
        {message.error ? (
          <p className="text-xs text-fg-muted">
            {t("error", { attempts: message.attempts, error: message.error })}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function AdminMailPage() {
  const t = useTranslations("pages.admin-mail");
  const [filters, setFilters] = useState({ status: "", template: "", page: 1 });
  const log = useMailLog(filters);

  return (
    <section className="flex max-w-[60rem] flex-col gap-5">
      <PageHeader
        title={t("title")}
        description={log.data ? t(`modes.${log.data.mode}`) : undefined}
      />
      <div role="search" className="flex flex-wrap gap-3">
        <NativeSelect
          aria-label={t("filters.status")}
          className="w-full @min-[40rem]:w-56"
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
        <NativeSelect
          aria-label={t("filters.template")}
          className="w-full @min-[40rem]:w-64"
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
      </div>
      <QueryState query={log} rows={8}>
        {(page) => {
          const pages = Math.max(Math.ceil(page.total / page.page_size), 1);
          return page.items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <>
              <ul className="flex flex-col border-b border-line">
                {page.items.map((message) => (
                  <MailRow key={message.id} message={message} />
                ))}
              </ul>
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
