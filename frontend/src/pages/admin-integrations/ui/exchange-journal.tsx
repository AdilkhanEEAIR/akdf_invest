"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  externalSystems,
  SimulatedMark,
  useExchanges,
  type ExternalSystem,
} from "@/entities/integration";
import { dateTimeFormat } from "@/shared/lib";
import {
  DataTable,
  EmptyState,
  Mark,
  NativeSelect,
  Pager,
  QueryState,
  Toolbar,
  ToolbarField,
} from "@/shared/ui";

export function ExchangeJournal() {
  const t = useTranslations("pages.admin-integrations.journal");
  const tSystem = useTranslations("entities.integration.systems");
  const moment = dateTimeFormat(useLocale(), { dateStyle: "short", timeStyle: "medium" });
  const [system, setSystem] = useState<ExternalSystem | "">("");
  const [page, setPage] = useState(1);
  const exchanges = useExchanges(system, page);

  return (
    <section aria-labelledby="exchange-journal" className="flex flex-col gap-4">
      <h2 id="exchange-journal" className="font-serif text-xl font-semibold text-fg">
        {t("title")}
      </h2>
      <Toolbar>
        <ToolbarField id="exchange-system" label={t("system")} className="@min-[40rem]:w-72">
          <NativeSelect
            id="exchange-system"
            value={system}
            onChange={(event) => {
              setSystem(externalSystems.find((item) => item === event.target.value) ?? "");
              setPage(1);
            }}
          >
            <option value="">{t("anySystem")}</option>
            {externalSystems.map((item) => (
              <option key={item} value={item}>
                {tSystem(item)}
              </option>
            ))}
          </NativeSelect>
        </ToolbarField>
      </Toolbar>
      <QueryState query={exchanges}>
        {(data) => {
          const pages = Math.max(Math.ceil(data.total / data.page_size), 1);
          return data.items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <>
              <DataTable
                caption={t("title")}
                columns={(["system", "what", "who", "outcome", "when"] as const).map((key) => ({
                  key,
                  label: t(`columns.${key}`),
                }))}
                rows={data.items.map((item) => ({
                  key: item.id,
                  cells: [
                    <span key="system" className="font-semibold text-fg">
                      {tSystem(item.system)}
                    </span>,
                    t(item.operation),
                    item.requested_by,
                    <span
                      key="outcome"
                      className="flex flex-wrap justify-end gap-x-4 gap-y-1 @min-[56rem]:justify-start"
                    >
                      <Mark tone={item.outcome === "ok" ? "good" : "bad"}>{t(item.outcome)}</Mark>
                      {item.simulated ? <SimulatedMark /> : null}
                    </span>,
                    moment.format(new Date(item.created_at)),
                  ],
                }))}
              />
              <Pager
                page={page}
                pages={pages}
                labels={{
                  previous: t("previous"),
                  next: t("next"),
                  current: t("current", { page, pages }),
                }}
                onChange={setPage}
              />
            </>
          );
        }}
      </QueryState>
    </section>
  );
}
