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
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  NativeSelect,
  Pager,
  PageHeader,
  TabPanel,
  Tabs,
} from "@/shared/ui";
import { AiSections } from "@/widgets/ai-sections";

const START: CallFilters = { provider: "", task: "", outcome: "", page: 1 };
const callColumns = ["time", "task", "model", "outcome", "tokens", "duration"] as const;
const tabs = ["models", "calls"] as const;
const order = { paused: 0, nokey: 1, ready: 2, off: 3 } as const;

function isTask(value: string): value is (typeof llmTasks)[number] {
  return llmTasks.some((task) => task === value);
}

function isOutcome(value: string): value is (typeof callOutcomes)[number] {
  return callOutcomes.some((outcome) => outcome === value);
}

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
          className="h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-sunken"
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
  const [tab, setTab] = useState<(typeof tabs)[number]>("models");
  const [filters, setFilters] = useState(START);
  const calls = useCalls(filters);
  const [now] = useState(() => Date.now());
  const dates = dateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" });
  const items = providers.data?.items ?? [];
  const providerNames = [...new Set(items.map((item) => item.provider))];
  const pages = calls.data ? Math.max(Math.ceil(calls.data.total / calls.data.page_size), 1) : 1;
  const ready = items.filter((item) => state(item, now) === "ready").length;
  const taskName = (task: string) => (isTask(task) ? t(`tasks.${task}`) : task);
  const outcomeName = (outcome: string) =>
    isOutcome(outcome) ? t(`outcomes.${outcome}`) : outcome;
  const rank = (item: ProviderStatus) =>
    item.last_error && state(item, now) === "ready" ? 0.5 : order[state(item, now)];

  const filter = (
    key: "provider" | "task" | "outcome",
    options: readonly string[],
    name: (value: string) => string,
  ) => (
    <NativeSelect
      aria-label={t(`filters.${key}`)}
      className="w-full @min-[40rem]:w-56"
      value={filters[key]}
      onChange={(event) => {
        setFilters({ ...filters, [key]: event.target.value, page: 1 });
      }}
    >
      <option value="">{t(`filters.${key}`)}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {name(option)}
        </option>
      ))}
    </NativeSelect>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("title")}
        description={
          providers.data
            ? providers.data.mode === "stub"
              ? t("leadStub")
              : t("lead", { ready, total: items.length })
            : undefined
        }
      />
      <AiSections current="providers" />
      <Tabs
        label={t("title")}
        tabs={tabs.map((id) => ({ id, label: t(`tabs.${id}`) }))}
        value={tab}
        onChange={setTab}
      />
      <TabPanel id={tab}>
        {tab === "models" ? (
          <div className="flex flex-col gap-6">
            {providers.isPending ? <LoadingState rows={6} /> : null}
            {providers.isError ? (
              <ErrorState
                error={providers.error}
                onRetry={() => {
                  void providers.refetch();
                }}
              />
            ) : null}
            {providerNames.map((provider) => (
              <section key={provider} aria-label={provider} className="flex flex-col">
                <h2 className="pb-2 text-sm font-semibold text-fg">{provider}</h2>
                <ul className="flex flex-col border-b border-line">
                  {items
                    .filter((item) => item.provider === provider)
                    .sort((first, second) => rank(first) - rank(second))
                    .map((item) => {
                      const current = state(item, now);
                      const day = item.usage.day;
                      const used = day.requests > 0 || day.tokens > 0;
                      return (
                        <li
                          key={item.model}
                          data-state={current}
                          className="grid gap-x-6 gap-y-2 border-t border-line py-3 @min-[64rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
                        >
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm break-all text-fg">
                                {item.model}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                                  stateStyles[current],
                                )}
                              >
                                {t(`states.${current}`)}
                              </span>
                            </span>
                            {current === "paused" && item.cooldown_until ? (
                              <span className="text-xs text-fg-muted">
                                {t("until", { time: dates.format(new Date(item.cooldown_until)) })}
                              </span>
                            ) : null}
                            {item.last_error ? (
                              <span className="text-xs break-words text-fg-danger">
                                {t("lastError", { error: item.last_error })}
                              </span>
                            ) : null}
                          </div>
                          {used ? (
                            <div className="grid grid-cols-2 gap-4 text-xs text-fg-muted">
                              <Meter
                                text={t("requestsDay", {
                                  value: usage(day.requests, item.limits.requests_per_day),
                                })}
                                used={day.requests}
                                limit={item.limits.requests_per_day}
                              />
                              <Meter
                                text={t("tokensDay", {
                                  value: usage(day.tokens, item.limits.tokens_per_day),
                                })}
                                used={day.tokens}
                                limit={item.limits.tokens_per_day}
                              />
                            </div>
                          ) : (
                            <p className="text-xs text-fg-muted">
                              {item.limits.requests_per_day === null
                                ? t("unused")
                                : t("unusedLimit", { limit: item.limits.requests_per_day })}
                            </p>
                          )}
                        </li>
                      );
                    })}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-3" role="search">
              {filter("provider", providerNames, (value) => value)}
              {filter("task", llmTasks, taskName)}
              {filter("outcome", callOutcomes, outcomeName)}
            </div>
            {calls.isPending ? <LoadingState rows={6} /> : null}
            {calls.isError ? (
              <ErrorState
                error={calls.error}
                onRetry={() => {
                  void calls.refetch();
                }}
              />
            ) : null}
            {calls.data?.items.length === 0 ? (
              <EmptyState illustration={null} title={t("noCalls")} />
            ) : null}
            {calls.data && calls.data.items.length > 0 ? (
              <table className="block w-full text-left text-sm @min-[64rem]:table">
                <caption className="sr-only">{t("tabs.calls")}</caption>
                <thead className="hidden border-b border-line text-xs text-fg-muted @min-[64rem]:table-header-group">
                  <tr>
                    {callColumns.map((column) => (
                      <th key={column} scope="col" className="px-3 py-2.5 font-medium first:pl-0">
                        {t(`callColumns.${column}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="block @min-[64rem]:table-row-group">
                  {calls.data.items.map((call) => (
                    <tr
                      key={call.id}
                      data-outcome={call.outcome}
                      className="grid grid-cols-2 gap-x-3 gap-y-1 border-b border-line py-3 align-top @min-[64rem]:table-row @min-[64rem]:py-0"
                    >
                      <td className="order-2 text-right text-xs whitespace-nowrap text-fg-muted tabular-nums @min-[64rem]:py-3 @min-[64rem]:pr-3 @min-[64rem]:text-left @min-[64rem]:text-sm">
                        {dates.format(new Date(call.created_at))}
                      </td>
                      <th scope="row" className="order-1 font-medium text-fg @min-[64rem]:p-3">
                        {taskName(call.task)}
                      </th>
                      <td className="order-3 col-span-2 text-fg-muted @min-[64rem]:p-3 @min-[64rem]:text-fg">
                        {call.provider}
                        <span className="block font-mono text-xs break-all text-fg-muted">
                          {call.model}
                        </span>
                      </td>
                      <td className="order-4 col-span-2 @min-[64rem]:p-3">
                        <span
                          className={
                            call.outcome === "success" || call.outcome === "cache_hit"
                              ? "text-fg-success"
                              : "text-fg-danger"
                          }
                        >
                          {outcomeName(call.outcome)}
                        </span>
                        {call.chain_position > 1 || call.attempt > 1 ? (
                          <span className="text-fg-muted">
                            {" · "}
                            {t("position", {
                              position: call.chain_position,
                              attempt: call.attempt,
                            })}
                          </span>
                        ) : null}
                        {call.error_message ? (
                          <span className="block text-xs break-words text-fg-muted">
                            {call.error_message}
                          </span>
                        ) : null}
                      </td>
                      <td className="order-5 text-xs text-fg-muted tabular-nums @min-[64rem]:p-3 @min-[64rem]:text-sm @min-[64rem]:text-fg">
                        <span className="@min-[64rem]:hidden">{t("callColumns.tokens")}: </span>
                        {call.prompt_tokens ?? "—"} / {call.completion_tokens ?? "—"}
                      </td>
                      <td className="order-6 text-right text-xs text-fg-muted tabular-nums @min-[64rem]:py-3 @min-[64rem]:pl-3 @min-[64rem]:text-left @min-[64rem]:text-sm @min-[64rem]:text-fg">
                        {t("duration", { ms: call.duration_ms })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
          </div>
        )}
      </TabPanel>
    </div>
  );
}
