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
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import {
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  Mark,
  Meter,
  NativeSelect,
  Pager,
  Panel,
  RecordHeader,
  TabPanel,
  Tabs,
  tileClass,
  Toolbar,
  ToolbarField,
  wellClass,
} from "@/shared/ui";
import { AiSections } from "@/widgets/ai-sections";

const START: CallFilters = { provider: "", task: "", outcome: "", page: 1 };
const callColumns = ["task", "model", "outcome", "tokens", "duration", "time"] as const;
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

function Usage({ text, used, limit }: { text: string; used: number; limit: number | null }) {
  const share = limit ? Math.min(used / limit, 1) : 0;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm text-fg">{text}</p>
      {limit === null ? null : (
        <Meter value={share} tone={share >= 0.9 ? "bad" : share >= 0.7 ? "warning" : "brand"} />
      )}
    </div>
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

const stateTones = {
  off: "none",
  nokey: "warning",
  paused: "bad",
  ready: "good",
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
  const number = numberFormat(locale);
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
    <ToolbarField id={`calls-${key}`} label={t(`filterLabels.${key}`)}>
      <NativeSelect
        id={`calls-${key}`}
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
    </ToolbarField>
  );

  return (
    <div className="flex flex-col gap-6">
      <RecordHeader
        title={t("title")}
        description={
          providers.data
            ? providers.data.mode === "stub"
              ? t("leadStub")
              : t("lead", { ready, total: items.length })
            : undefined
        }
        actions={<AiSections current="providers" />}
        figuresLabel={t("figures.label")}
        figures={
          providers.data
            ? [
                { key: "ready", label: t("figures.ready"), value: ready },
                { key: "stopped", label: t("figures.stopped"), value: items.length - ready },
                {
                  key: "requests",
                  label: t("figures.requests"),
                  value: number.format(
                    items.reduce((sum, item) => sum + item.usage.day.requests, 0),
                  ),
                },
                {
                  key: "tokens",
                  label: t("figures.tokens"),
                  value: number.format(items.reduce((sum, item) => sum + item.usage.day.tokens, 0)),
                },
              ]
            : []
        }
      />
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
              <Panel
                key={provider}
                id={`provider-${provider}`}
                title={provider}
                count={items.filter((item) => item.provider === provider).length}
              >
                <ul className="grid gap-4 @min-[56rem]:grid-cols-2 @min-[56rem]:[&>:last-child:nth-child(odd)]:col-span-2">
                  {items
                    .filter((item) => item.provider === provider)
                    .sort((first, second) => rank(first) - rank(second))
                    .map((item) => {
                      const current = state(item, now);
                      const { day } = item.usage;
                      const used = day.requests > 0 || day.tokens > 0;
                      return (
                        <li
                          key={item.model}
                          data-state={current}
                          className={cn(tileClass, "flex flex-col gap-4 p-5")}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                            <h3 className="min-w-0 font-semibold break-all text-fg">
                              {item.model}
                            </h3>
                            <Mark tone={stateTones[current]}>{t(`states.${current}`)}</Mark>
                          </div>
                          {(current === "paused" && item.cooldown_until) || item.last_error ? (
                            <div className={cn(wellClass, "flex flex-col gap-1 text-sm")}>
                              {current === "paused" && item.cooldown_until ? (
                                <p className="font-medium text-fg">
                                  {t("until", {
                                    time: dates.format(new Date(item.cooldown_until)),
                                  })}
                                </p>
                              ) : null}
                              {item.last_error ? (
                                <p className="break-words text-fg-danger">
                                  {t("lastError", { error: item.last_error })}
                                </p>
                              ) : null}
                            </div>
                          ) : null}
                          <div
                            className={cn(
                              "mt-auto grid items-end gap-4",
                              used && "@min-[30rem]:grid-cols-2",
                            )}
                          >
                            <Usage
                              text={
                                used
                                  ? t("requestsDay", {
                                      value: usage(day.requests, item.limits.requests_per_day),
                                    })
                                  : item.limits.requests_per_day === null
                                    ? t("unused")
                                    : t("unusedLimit", { limit: item.limits.requests_per_day })
                              }
                              used={day.requests}
                              limit={item.limits.requests_per_day}
                            />
                            {used ? (
                              <Usage
                                text={t("tokensDay", {
                                  value: usage(day.tokens, item.limits.tokens_per_day),
                                })}
                                used={day.tokens}
                                limit={item.limits.tokens_per_day}
                              />
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </Panel>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <Toolbar>
              {filter("provider", providerNames, (value) => value)}
              {filter("task", llmTasks, taskName)}
              {filter("outcome", callOutcomes, outcomeName)}
            </Toolbar>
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
              <DataTable
                caption={t("tabs.calls")}
                columns={callColumns.map((key) => ({ key, label: t(`callColumns.${key}`) }))}
                rows={calls.data.items.map((call) => ({
                  key: call.id,
                  cells: [
                    <span key="task" className="font-semibold text-fg">
                      {taskName(call.task)}
                    </span>,
                    <span key="model" className="flex flex-col">
                      <span className="font-medium text-fg">{call.provider}</span>
                      <span className="break-all text-fg-muted">{call.model}</span>
                    </span>,
                    <span
                      key="outcome"
                      className="inline-flex flex-col items-end gap-1 @min-[56rem]:items-start"
                    >
                      <Mark
                        tone={
                          call.outcome === "success" || call.outcome === "cache_hit"
                            ? "good"
                            : "bad"
                        }
                      >
                        {outcomeName(call.outcome)}
                      </Mark>
                      {call.chain_position > 1 || call.attempt > 1 ? (
                        <span className="text-fg-muted">
                          {t("position", { position: call.chain_position, attempt: call.attempt })}
                        </span>
                      ) : null}
                      {call.error_message ? (
                        <span className="break-words text-fg-muted">{call.error_message}</span>
                      ) : null}
                    </span>,
                    `${String(call.prompt_tokens ?? "—")} / ${String(call.completion_tokens ?? "—")}`,
                    t("duration", { ms: call.duration_ms }),
                    dates.format(new Date(call.created_at)),
                  ],
                }))}
              />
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
