"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  callOutcomes,
  llmTasks,
  useCalls,
  useProviders,
  type CallFilters,
  type ProviderStatus,
} from "@/entities/llm-provider";
import { cn } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState, NativeSelect, Pager } from "@/shared/ui";

const START: CallFilters = { provider: "", task: "", outcome: "", page: 1 };
const providerColumns = ["model", "state", "minute", "day", "error"] as const;
const callColumns = ["time", "task", "model", "outcome", "position", "tokens", "duration"] as const;

function usage(used: number, limit: number | null): string {
  return limit === null ? String(used) : `${String(used)} / ${String(limit)}`;
}

function state(item: ProviderStatus, now: number): "off" | "nokey" | "paused" | "ready" {
  if (!item.enabled) {
    return "off";
  }
  if (!item.has_key) {
    return "nokey";
  }
  if (item.cooldown_until && new Date(item.cooldown_until).getTime() > now) {
    return "paused";
  }
  return "ready";
}

const stateStyles = {
  off: "bg-muted text-muted-foreground",
  nokey: "bg-amber-100 text-amber-900",
  paused: "bg-red-100 text-red-900",
  ready: "bg-emerald-100 text-emerald-900",
} as const;

export function AdminAiView() {
  const t = useTranslations("pages.admin-ai");
  const locale = useLocale();
  const providers = useProviders();
  const [filters, setFilters] = useState(START);
  const calls = useCalls(filters);
  const [now] = useState(() => Date.now());
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });
  const providerNames = [...new Set((providers.data?.items ?? []).map((item) => item.provider))];
  const pages = calls.data ? Math.max(Math.ceil(calls.data.total / calls.data.page_size), 1) : 1;

  const filter = (key: "provider" | "task" | "outcome", options: readonly string[]) => (
    <NativeSelect
      aria-label={t(`filters.${key}`)}
      className="w-48"
      value={filters[key]}
      onChange={(event) => {
        setFilters({ ...filters, [key]: event.target.value, page: 1 });
      }}
    >
      <option value="">{t(`filters.${key}`)}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </NativeSelect>
  );

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="providers-title" className="flex flex-col gap-3">
        <h1 id="providers-title" className="text-2xl font-semibold tracking-tight">
          {t("title")}
        </h1>
        {providers.data ? (
          <p className="text-sm">{t("mode", { mode: providers.data.mode })}</p>
        ) : null}
        {providers.isPending ? <LoadingState rows={6} /> : null}
        {providers.isError ? (
          <ErrorState
            error={providers.error}
            onRetry={() => {
              void providers.refetch();
            }}
          />
        ) : null}
        {providers.data ? (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <caption className="sr-only">{t("title")}</caption>
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  {providerColumns.map((column) => (
                    <th key={column} scope="col" className="p-2 font-medium">
                      {t(`columns.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {providers.data.items.map((item) => {
                  const current = state(item, now);
                  return (
                    <tr key={`${item.provider}-${item.model}`} className="border-t align-top">
                      <th scope="row" className="p-2 font-medium">
                        {item.provider}
                        <span className="text-muted-foreground block font-mono text-xs">
                          {item.model}
                        </span>
                      </th>
                      <td className="p-2">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-xs font-medium",
                            stateStyles[current],
                          )}
                        >
                          {t(`states.${current}`)}
                        </span>
                        {current === "paused" && item.cooldown_until ? (
                          <span className="text-muted-foreground block text-xs">
                            {t("until", { time: dates.format(new Date(item.cooldown_until)) })}
                          </span>
                        ) : null}
                      </td>
                      <td className="p-2">
                        {t("requests", {
                          value: usage(item.usage.minute.requests, item.limits.requests_per_minute),
                        })}
                        <span className="block">
                          {t("tokens", {
                            value: usage(item.usage.minute.tokens, item.limits.tokens_per_minute),
                          })}
                        </span>
                      </td>
                      <td className="p-2">
                        {t("requests", {
                          value: usage(item.usage.day.requests, item.limits.requests_per_day),
                        })}
                        <span className="block">
                          {t("tokens", {
                            value: usage(item.usage.day.tokens, item.limits.tokens_per_day),
                          })}
                        </span>
                      </td>
                      <td className="text-muted-foreground max-w-xs p-2 text-xs break-words">
                        {item.last_error ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
      <section aria-labelledby="calls-title" className="flex flex-col gap-3">
        <h2 id="calls-title" className="text-xl font-semibold tracking-tight">
          {t("callsTitle")}
        </h2>
        <div className="flex flex-wrap gap-2" role="search">
          {filter("provider", providerNames)}
          {filter("task", llmTasks)}
          {filter("outcome", callOutcomes)}
        </div>
        {calls.data?.items.length === 0 ? <EmptyState title={t("noCalls")} /> : null}
        {calls.data && calls.data.items.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <caption className="sr-only">{t("callsTitle")}</caption>
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  {callColumns.map((column) => (
                    <th key={column} scope="col" className="p-2 font-medium">
                      {t(`callColumns.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calls.data.items.map((call) => (
                  <tr key={call.id} className="border-t align-top">
                    <td className="p-2 whitespace-nowrap">
                      {dates.format(new Date(call.created_at))}
                    </td>
                    <td className="p-2">{call.task}</td>
                    <td className="p-2">
                      {call.provider}
                      <span className="text-muted-foreground block font-mono text-xs">
                        {call.model}
                      </span>
                    </td>
                    <td className="p-2">
                      {call.outcome}
                      {call.error_message ? (
                        <span className="text-muted-foreground block text-xs">
                          {call.error_message}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-2">
                      {t("position", { position: call.chain_position, attempt: call.attempt })}
                    </td>
                    <td className="p-2">
                      {call.prompt_tokens ?? "—"} / {call.completion_tokens ?? "—"}
                    </td>
                    <td className="p-2">{t("duration", { ms: call.duration_ms })}</td>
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
    </div>
  );
}
