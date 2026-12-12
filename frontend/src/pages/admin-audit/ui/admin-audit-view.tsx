"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useAudit, type AuditFilters } from "@/entities/audit-entry";
import { EmptyState, ErrorState, Input, LoadingState, Pager } from "@/shared/ui";

const START: AuditFilters = { action: "", entity_type: "", date_from: "", date_to: "", page: 1 };
const textFilters = ["action", "entity_type"] as const;
const dateFilters = ["date_from", "date_to"] as const;
const columns = ["time", "actor", "action", "entity", "request", "details"] as const;

export function AdminAuditView() {
  const t = useTranslations("pages.admin-audit");
  const locale = useLocale();
  const [filters, setFilters] = useState(START);
  const audit = useAudit(filters);
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });
  const pages = audit.data ? Math.max(Math.ceil(audit.data.total / audit.data.page_size), 1) : 1;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <div className="flex flex-wrap gap-2" role="search">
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
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[64rem] text-left text-sm">
            <caption className="sr-only">{t("title")}</caption>
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col" className="p-2 font-medium">
                    {t(`columns.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {audit.data.items.map((entry) => (
                <tr key={entry.id} className="border-t align-top">
                  <td className="p-2 whitespace-nowrap">
                    {dates.format(new Date(entry.created_at))}
                  </td>
                  <td className="p-2">
                    {entry.actor_name ??
                      t(`roles.${entry.actor_role === "system" ? "system" : "guest"}`)}
                    <span className="text-muted-foreground block text-xs">{entry.actor_role}</span>
                  </td>
                  <td className="p-2 font-mono text-xs">{entry.action}</td>
                  <td className="p-2">
                    {entry.entity_type}
                    <span className="text-muted-foreground block font-mono text-xs">
                      {entry.entity_id ?? "—"}
                    </span>
                  </td>
                  <td className="p-2 font-mono text-xs">
                    {entry.request_id ?? "—"}
                    <span className="text-muted-foreground block">{entry.ip_address ?? ""}</span>
                  </td>
                  <td className="p-2 font-mono text-xs break-all">
                    {Object.keys(entry.details).length > 0 ? JSON.stringify(entry.details) : "—"}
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
