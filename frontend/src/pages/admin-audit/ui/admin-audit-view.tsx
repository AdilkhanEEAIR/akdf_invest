"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useAudit, type AuditFilters } from "@/entities/audit-entry";
import { EmptyState, ErrorState, Input, LoadingState, PageHeader, Pager } from "@/shared/ui";
import { dateTimeFormat } from "@/shared/lib";

const START: AuditFilters = { action: "", entity_type: "", date_from: "", date_to: "", page: 1 };
const textFilters = ["action", "entity_type"] as const;
const dateFilters = ["date_from", "date_to"] as const;
const columns = ["time", "actor", "action", "entity", "request", "details"] as const;

export function AdminAuditView() {
  const t = useTranslations("pages.admin-audit");
  const locale = useLocale();
  const [filters, setFilters] = useState(START);
  const audit = useAudit(filters);
  const dates = dateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });
  const pages = audit.data ? Math.max(Math.ceil(audit.data.total / audit.data.page_size), 1) : 1;

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <div
        className="flex flex-wrap gap-3 rounded-xl border-2 border-line-card bg-surface p-4 shadow-xs"
        role="search"
      >
        {textFilters.map((key) => (
          <Input
            key={key}
            aria-label={t(`filters.${key}`)}
            placeholder={t(`filters.${key}`)}
            className="w-56"
            value={filters[key]}
            onChange={(event) => {
              setFilters({ ...filters, [key]: event.target.value.trim(), page: 1 });
            }}
          />
        ))}
        {dateFilters.map((key) => (
          <Input
            key={key}
            type="date"
            aria-label={t(`filters.${key}`)}
            className="w-44"
            value={filters[key]}
            onChange={(event) => {
              setFilters({ ...filters, [key]: event.target.value, page: 1 });
            }}
          />
        ))}
      </div>
      {audit.isPending ? <LoadingState rows={6} /> : null}
      {audit.isError ? (
        <ErrorState
          error={audit.error}
          onRetry={() => {
            void audit.refetch();
          }}
        />
      ) : null}
      {audit.data?.items.length === 0 ? <EmptyState title={t("empty")} /> : null}
      {audit.data && audit.data.items.length > 0 ? (
        <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="p-3 font-semibold">
                    {t(`columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {audit.data.items.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-line align-top transition-colors duration-(--duration-fast) hover:bg-brand-subtle"
                >
                  <td className="p-3 whitespace-nowrap">
                    {dates.format(new Date(entry.created_at))}
                  </td>
                  <td className="p-3">
                    {entry.actor_name ??
                      t(`roles.${entry.actor_role === "system" ? "system" : "guest"}`)}
                    <span className="text-fg-muted block text-xs">{entry.actor_role}</span>
                  </td>
                  <td className="p-3 font-mono text-xs">{entry.action}</td>
                  <td className="p-3">
                    {entry.entity_type}
                    <span className="text-fg-muted block font-mono text-xs">
                      {entry.entity_id ?? "—"}
                    </span>
                  </td>
                  <td className="p-3 font-mono text-xs">
                    {entry.request_id ?? "—"}
                    <span className="text-fg-muted block">{entry.ip_address ?? ""}</span>
                  </td>
                  <td className="p-3 text-xs">
                    {Object.keys(entry.details).length > 0 ? (
                      <details className="group">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm font-medium text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand [&::-webkit-details-marker]:hidden">
                          <ChevronRight
                            aria-hidden="true"
                            className="size-4 transition-transform duration-(--duration-fast) group-open:rotate-90"
                          />
                          {t("detailsCount", { count: Object.keys(entry.details).length })}
                        </summary>
                        <code className="mt-2 block rounded-lg bg-sunken p-2 font-mono break-all text-fg">
                          {JSON.stringify(entry.details)}
                        </code>
                      </details>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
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
