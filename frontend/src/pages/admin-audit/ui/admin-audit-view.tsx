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
import { cn, dateTimeFormat, groupBy } from "@/shared/lib";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  NativeSelect,
  PageHeader,
  Pager,
  Panel,
  StateGlyph,
  tileClass,
  Toolbar,
  ToolbarField,
  wellClass,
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

const MIN_RUN = 3;
const troubles = /failed|infected|disabled|breached/;
const visits: ReadonlySet<string> = new Set(["auth.login", "auth.logout"]);
const timeStyle = { hour: "2-digit", minute: "2-digit" } as const;

type OnPerson = (id: string, name: string) => void;

function kindOf(entry: AuditEntry): string {
  return visits.has(entry.action) ? "visit" : entry.action;
}

function runsOf(entries: AuditEntry[]): AuditEntry[][] {
  const runs: AuditEntry[][] = [];
  for (const entry of entries) {
    const last = runs.at(-1);
    if (last?.[0] && kindOf(last[0]) === kindOf(entry)) {
      last.push(entry);
    } else {
      runs.push([entry]);
    }
  }
  return runs.flatMap((run) => (run.length < MIN_RUN ? run.map((entry) => [entry]) : [run]));
}

function useEntryNames() {
  const t = useTranslations("pages.admin-audit");
  return {
    nameOf: (entry: AuditEntry) =>
      entry.actor_name ?? t(`roles.${entry.actor_role === "system" ? "system" : "guest"}`),
    actionOf: (entry: AuditEntry) =>
      isAuditAction(entry.action) ? t(`actions.${entry.action}`) : entry.action,
  };
}

function Entry({ entry, onPerson }: { entry: AuditEntry; onPerson: OnPerson }) {
  const t = useTranslations("pages.admin-audit");
  const time = dateTimeFormat(useLocale(), timeStyle);
  const { nameOf, actionOf } = useEntryNames();
  const [open, setOpen] = useState(false);
  const name = nameOf(entry);
  const action = actionOf(entry);
  const actorId = entry.actor_id;
  const facts: [string, string][] = [
    [t("details.code"), entry.action],
    [t("details.entity"), [entry.entity_type, entry.entity_id].filter(Boolean).join(" ")],
    [t("details.role"), entry.actor_role],
    ...(entry.request_id
      ? [[t("details.request"), entry.request_id] satisfies [string, string]]
      : []),
    ...(entry.ip_address
      ? [[t("details.address"), entry.ip_address] satisfies [string, string]]
      : []),
    ...Object.entries(entry.details).map(([key, value]): [string, string] => [key, shown(value)]),
  ];

  return (
    <li className={cn(tileClass, "flex flex-col gap-4 px-4 py-3")}>
      <div className="flex items-center gap-3.5">
        <Avatar
          name={name}
          className="size-10 shrink-0 bg-inverse text-fg-on-inverse shadow-disc"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="min-w-0 break-words text-fg">
            {actorId && entry.actor_name ? (
              <button
                type="button"
                title={t("onlyPerson", { name })}
                className="block cursor-pointer rounded-sm text-left font-semibold text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                onClick={() => {
                  onPerson(actorId, name);
                }}
              >
                {name}
              </button>
            ) : (
              <span className="block font-semibold">{name}</span>
            )}
            <span className="sr-only">{t("phraseJoin")}</span>
            <span className="block text-fg">{action}</span>
          </p>
          <time dateTime={entry.created_at} className="text-sm text-fg-muted">
            {time.format(new Date(entry.created_at))}
          </time>
        </div>
        {troubles.test(entry.action) ? <StateGlyph tone="bad" state="attention" /> : null}
        <Button
          variant="outline"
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
        <dl
          className={cn(
            wellClass,
            "grid gap-x-8 gap-y-3 text-sm @min-[40rem]:grid-cols-2 @min-[72rem]:grid-cols-3",
          )}
        >
          {facts.map(([key, value]) => (
            <div key={key} className="flex min-w-0 flex-col gap-0.5">
              <dt className="break-words text-fg-muted">{key}</dt>
              <dd className="font-mono break-all text-fg">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  );
}

function Run({ entries, onPerson }: { entries: AuditEntry[]; onPerson: OnPerson }) {
  const t = useTranslations("pages.admin-audit");
  const time = dateTimeFormat(useLocale(), timeStyle);
  const { nameOf, actionOf } = useEntryNames();
  const [open, setOpen] = useState(false);
  const [newest] = entries;
  const oldest = entries.at(-1);
  if (!newest || !oldest) {
    return null;
  }
  const action = entries.every((entry) => entry.action === newest.action)
    ? actionOf(newest)
    : t("visits");
  const names = [...new Set(entries.map(nameOf))];
  const from = time.format(new Date(oldest.created_at));
  const to = time.format(new Date(newest.created_at));

  return (
    <li className={cn(tileClass, "flex flex-col gap-4 px-4 py-3")}>
      <div className="flex items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-fg-on-brand shadow-disc"
        >
          {entries.length}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="min-w-0 break-words text-fg">
            <span className="block font-semibold first-letter:uppercase">{action}</span>
            {t("runCount", { count: entries.length })}
          </p>
          <p className="line-clamp-2 text-sm break-words text-fg-muted">
            {from === to ? to : t("runTime", { from, to })}
            {t("phraseJoin")}
            {names.join(", ")}
          </p>
        </div>
        {troubles.test(newest.action) ? <StateGlyph tone="bad" state="attention" /> : null}
        <Button
          variant="outline"
          size="icon-sm"
          aria-expanded={open}
          aria-label={t("runOpen", { action, count: entries.length })}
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
        <ul className="flex flex-col gap-3 rounded-lg bg-page p-3">
          {entries.map((entry) => (
            <Entry key={entry.id} entry={entry} onPerson={onPerson} />
          ))}
        </ul>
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
  const days = groupBy(audit.data?.items ?? [], (entry) => day.format(new Date(entry.created_at)));
  const onPerson: OnPerson = (id, name) => {
    setPerson(name);
    setFilters({ ...filters, actor_id: id, page: 1 });
  };
  const actions = auditActions
    .map((action) => ({ action, name: t(`actions.${action}`) }))
    .sort((first, second) => first.name.localeCompare(second.name, locale));

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <Toolbar
        action={
          filters.actor_id ? (
            <Button
              type="button"
              variant="outline"
              aria-label={t("clearPerson", { name: person })}
              onClick={() => {
                setFilters({ ...filters, actor_id: "", page: 1 });
              }}
            >
              {person}
              <X aria-hidden="true" />
            </Button>
          ) : null
        }
      >
        <ToolbarField id="audit-action" label={t("filters.action")} className="@min-[40rem]:w-80">
          <NativeSelect
            id="audit-action"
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
        </ToolbarField>
        {dateFilters.map((key) => (
          <ToolbarField
            key={key}
            id={`audit-${key}`}
            label={t(`filters.${key}`)}
            className="@min-[40rem]:w-44"
          >
            <Input
              id={`audit-${key}`}
              type="date"
              value={filters[key]}
              onChange={(event) => {
                setFilters({ ...filters, [key]: event.target.value, page: 1 });
              }}
            />
          </ToolbarField>
        ))}
      </Toolbar>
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
      {days.map(([title, entries], index) => (
        <Panel key={title} id={`audit-day-${String(index)}`} title={title} count={entries.length}>
          <ul className="flex flex-col gap-3">
            {runsOf(entries).map((run) => {
              const [entry] = run;
              if (!entry) {
                return null;
              }
              return run.length === 1 ? (
                <Entry key={entry.id} entry={entry} onPerson={onPerson} />
              ) : (
                <Run key={entry.id} entries={run} onPerson={onPerson} />
              );
            })}
          </ul>
        </Panel>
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
