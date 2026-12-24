"use client";

import { ChevronDown, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  auditActions,
  isAuditAction,
  useAudit,
  type AuditEntry,
  type AuditFilters,
} from "@/entities/audit-entry";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  NativeSelect,
  PageHeader,
  Pager,
} from "@/shared/ui";

const START: AuditFilters = {
  actor_id: "",
  action: "",
  entity_type: "",
  date_from: "",
  date_to: "",
  page: 1,
};
const dateFilters = ["date_from", "date_to"] as const;

function shown(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function Entry({
  entry,
  onPerson,
}: {
  entry: AuditEntry;
  onPerson: (id: string, name: string) => void;
}) {
  const t = useTranslations("pages.admin-audit");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const time = dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const name = entry.actor_name ?? t(`roles.${entry.actor_role === "system" ? "system" : "guest"}`);
  const action = isAuditAction(entry.action) ? t(`actions.${entry.action}`) : entry.action;
  const details = Object.entries(entry.details);
  const actorId = entry.actor_id;

  return (
    <li className="border-t border-line">
      <div className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2.5">
        <time dateTime={entry.created_at} className="pt-0.5 text-sm text-fg-muted tabular-nums">
          {time.format(new Date(entry.created_at))}
        </time>
        <p className="min-w-0 text-sm break-words text-fg">
          {actorId && entry.actor_name ? (
            <button
              type="button"
              title={t("onlyPerson", { name })}
              className="rounded-sm font-semibold text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
              onClick={() => {
                onPerson(actorId, name);
              }}
            >
              {name}
            </button>
          ) : (
            <span className="font-semibold">{name}</span>
          )}
          {t("phraseJoin")}
          {action}
        </p>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-expanded={open}
          aria-label={t("detailsOf", { name, action })}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <ChevronDown
            aria-hidden="true"
            className={cn("transition-transform duration-(--duration-fast)", open && "rotate-180")}
          />
        </Button>
      </div>
      {open ? (
        <dl className="mb-3 ml-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-xl bg-sunken p-3 text-xs @min-[48rem]:ml-16">
          <dt className="text-fg-muted">{t("details.code")}</dt>
          <dd className="font-mono break-all text-fg">{entry.action}</dd>
          <dt className="text-fg-muted">{t("details.entity")}</dt>
          <dd className="font-mono break-all text-fg">
            {entry.entity_type}
            {entry.entity_id ? ` ${entry.entity_id}` : ""}
          </dd>
          <dt className="text-fg-muted">{t("details.role")}</dt>
          <dd className="text-fg">{entry.actor_role}</dd>
          {entry.request_id ? (
            <>
              <dt className="text-fg-muted">{t("details.request")}</dt>
              <dd className="font-mono break-all text-fg">{entry.request_id}</dd>
            </>
          ) : null}
          {entry.ip_address ? (
            <>
              <dt className="text-fg-muted">{t("details.address")}</dt>
              <dd className="font-mono break-all text-fg">{entry.ip_address}</dd>
            </>
          ) : null}
          {details.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="font-mono text-fg-muted">{key}</dt>
              <dd className="font-mono break-all text-fg">{shown(value)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  );
}

export function AdminAuditView() {
  const t = useTranslations("pages.admin-audit");
  const locale = useLocale();
  const [filters, setFilters] = useState(START);
  const [person, setPerson] = useState("");
  const audit = useAudit(filters);
  const day = dateTimeFormat(locale, { dateStyle: "long" });
  const pages = audit.data ? Math.max(Math.ceil(audit.data.total / audit.data.page_size), 1) : 1;
  const filtered =
    filters.actor_id !== "" ||
    filters.action !== "" ||
    filters.date_from !== "" ||
    filters.date_to !== "";
  const days = new Map<string, AuditEntry[]>();
  for (const entry of audit.data?.items ?? []) {
    const key = day.format(new Date(entry.created_at));
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  const actions = auditActions
    .map((action) => ({ action, name: t(`actions.${action}`) }))
    .sort((first, second) => first.name.localeCompare(second.name, locale));

  return (
    <section className="flex flex-col gap-5">
      <PageHeader title={t("title")} />
      <div role="search" className="flex flex-wrap items-center gap-3">
        <NativeSelect
          aria-label={t("filters.action")}
          className="w-full @min-[40rem]:w-72"
          value={filters.action}
          onChange={(event) => {
            setFilters({ ...filters, action: event.target.value, page: 1 });
          }}
        >
          <option value="">{t("filters.anyAction")}</option>
          {actions.map(({ action, name }) => (
            <option key={action} value={action} className="first-letter:uppercase">
              {name}
            </option>
          ))}
        </NativeSelect>
        {dateFilters.map((key) => (
          <Input
            key={key}
            type="date"
            aria-label={t(`filters.${key}`)}
            className="min-w-0 flex-1 @min-[40rem]:w-44 @min-[40rem]:flex-none"
            value={filters[key]}
            onChange={(event) => {
              setFilters({ ...filters, [key]: event.target.value, page: 1 });
            }}
          />
        ))}
        {filters.actor_id ? (
          <button
            type="button"
            aria-label={t("clearPerson", { name: person })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line-brand bg-brand-soft px-3 text-sm font-medium text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
            onClick={() => {
              setFilters({ ...filters, actor_id: "", page: 1 });
            }}
          >
            {person}
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
      {audit.isPending ? <LoadingState rows={8} /> : null}
      {audit.isError ? (
        <ErrorState
          error={audit.error}
          onRetry={() => {
            void audit.refetch();
          }}
        />
      ) : null}
      {audit.data?.items.length === 0 ? (
        <EmptyState
          illustration={null}
          title={t("empty")}
          action={
            filtered ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFilters(START);
                }}
              >
                {t("reset")}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {[...days.entries()].map(([title, entries]) => (
        <section key={title} aria-label={title} className="flex flex-col">
          <h2 className="pb-2 text-sm font-semibold text-fg">{title}</h2>
          <ul className="flex flex-col border-b border-line">
            {entries.map((entry) => (
              <Entry
                key={entry.id}
                entry={entry}
                onPerson={(id, name) => {
                  setPerson(name);
                  setFilters({ ...filters, actor_id: id, page: 1 });
                }}
              />
            ))}
          </ul>
        </section>
      ))}
      <Pager
        page={filters.page}
        pages={pages}
        labels={{
          previous: t("previous"),
          next: t("next"),
          current: t("page", { page: filters.page, pages }),
        }}
        onChange={(page) => {
          setFilters({ ...filters, page });
        }}
      />
    </section>
  );
}
