"use client";

import { Cpu } from "lucide-react";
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
import { cn, dateTimeFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState, NativeSelect, Pager } from "@/shared/ui";

const START: CallFilters = { provider: "", task: "", outcome: "", page: 1 };
const providerColumns = ["model", "state", "minute", "day", "error"] as const;
const callColumns = ["time", "task", "model", "outcome", "position", "tokens", "duration"] as const;

function usage(used: number, limit: number | null): string {
  return limit === null ? String(used) : `${String(used)} / ${String(limit)}`;
}

function Meter({ text, used, limit }: { text: string; used: number; limit: number | null }) {
  const share = limit ? Math.min(used / limit, 1) : null;
  return (
    <span className="flex flex-col gap-1">
      <span className="tabular-nums">{text}</span>
      {share === null ? null : (
        <span
          aria-hidden="true"
          data-level={share >= 0.9 ? "high" : share >= 0.7 ? "medium" : "low"}
          className="h-1.5 w-32 overflow-hidden rounded-full bg-page"
        >
          <span
            className={cn(
              "block h-full origin-left rounded-full",
              share >= 0.9 ? "bg-data-danger" : share >= 0.7 ? "bg-highlight" : "bg-brand",
            )}
            style={{ transform: `scaleX(${String(share)})` }}
          />
        </span>
      )}
    </span>
  );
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
  off: "bg-sunken text-fg-muted",
  nokey: "bg-warning-soft text-fg-warning",
  paused: "bg-danger-soft text-fg-danger",
  ready: "bg-success-soft text-fg-success",
} as const;

export function AdminAiView() {
  const t = useTranslations("pages.admin-ai");
  const locale = useLocale();
  const providers = useProviders();
  const [filters, setFilters] = useState(START);
  const calls = useCalls(filters);
  const [now] = useState(() => Date.now());
  const dates = dateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });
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
        <h1 id="providers-title" className="text-3xl font-semibold tracking-tight text-fg">
          {t("title")}
        </h1>
        {providers.data ? (
          <p className="inline-flex w-fit items-center gap-2 rounded-full bg-sunken px-3 py-1 text-sm text-fg">
            <Cpu aria-hidden="true" className="size-4 text-fg-brand" />
            {t("mode", { mode: providers.data.mode })}
          </p>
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
          <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <caption className="sr-only">{t("title")}</caption>
              <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
                <tr>
                  {providerColumns.map((column) => (
                    <th key={column} scope="col" className="p-3 font-semibold">
                      {t(`columns.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {providers.data.items.map((item) => {
                  const current = state(item, now);
                  return (
                    <tr
                      key={`${item.provider}-${item.model}`}
                      className="border-t border-line align-top"
                    >
                      <th scope="row" className="p-3 font-semibold">
                        {item.provider}
                        <span className="text-fg-muted block font-mono text-xs">{item.model}</span>
                      </th>
                      <td className="p-3">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            stateStyles[current],
                          )}
                        >
                          {t(`states.${current}`)}
                        </span>
                        {current === "paused" && item.cooldown_until ? (
                          <span className="text-fg-muted block text-xs">
                            {t("until", { time: dates.format(new Date(item.cooldown_until)) })}
                          </span>
                        ) : null}
                      </td>
                      {(["minute", "day"] as const).map((period) => {
                        const limits =
                          period === "minute"
                            ? [item.limits.requests_per_minute, item.limits.tokens_per_minute]
                            : [item.limits.requests_per_day, item.limits.tokens_per_day];
                        const used = item.usage[period];
                        return (
                          <td key={period} className="p-3">
                            <span className="flex flex-col gap-2">
                              <Meter
                                text={t("requests", {
                                  value: usage(used.requests, limits[0] ?? null),
                                })}
                                used={used.requests}
                                limit={limits[0] ?? null}
                              />
                              <Meter
                                text={t("tokens", { value: usage(used.tokens, limits[1] ?? null) })}
                                used={used.tokens}
                                limit={limits[1] ?? null}
                              />
                            </span>
                          </td>
                        );
                      })}
                      <td className="text-fg-muted max-w-xs p-2 text-xs break-words">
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
        <h2 id="calls-title" className="text-2xl font-semibold tracking-tight text-fg">
          {t("callsTitle")}
        </h2>
        <div className="flex flex-wrap gap-2" role="search">
          {filter("provider", providerNames)}
          {filter("task", llmTasks)}
          {filter("outcome", callOutcomes)}
        </div>
        {calls.data?.items.length === 0 ? <EmptyState title={t("noCalls")} /> : null}
        {calls.data && calls.data.items.length > 0 ? (
          <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
            <table className="w-full min-w-[60rem] text-left text-sm">
              <caption className="sr-only">{t("callsTitle")}</caption>
              <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
                <tr>
                  {callColumns.map((column) => (
                    <th key={column} scope="col" className="p-3 font-semibold">
                      {t(`callColumns.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {calls.data.items.map((call) => (
                  <tr key={call.id} className="border-t border-line align-top">
                    <td className="p-3 whitespace-nowrap">
                      {dates.format(new Date(call.created_at))}
                    </td>
                    <td className="p-3">{call.task}</td>
                    <td className="p-3">
                      {call.provider}
                      <span className="text-fg-muted block font-mono text-xs">{call.model}</span>
                    </td>
                    <td className="p-3">
                      {call.outcome}
                      {call.error_message ? (
                        <span className="text-fg-muted block text-xs">{call.error_message}</span>
                      ) : null}
                    </td>
                    <td className="p-3">
                      {t("position", { position: call.chain_position, attempt: call.attempt })}
                    </td>
                    <td className="p-3">
                      {call.prompt_tokens ?? "—"} / {call.completion_tokens ?? "—"}
                    </td>
                    <td className="p-3">{t("duration", { ms: call.duration_ms })}</td>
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
