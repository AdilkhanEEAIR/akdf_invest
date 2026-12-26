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
import { FactTable, Mark, NativeSelect, Pager, QueryState } from "@/shared/ui";

export function ExchangeJournal() {
  const t = useTranslations("pages.admin-integrations.journal");
  const tSystem = useTranslations("entities.integration.systems");
  const moment = dateTimeFormat(useLocale(), { dateStyle: "short", timeStyle: "medium" });
  const [system, setSystem] = useState<ExternalSystem | "">("");
  const [page, setPage] = useState(1);
  const exchanges = useExchanges(system, page);

  return (
    <section aria-labelledby="exchange-journal" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="exchange-journal" className="text-lg font-semibold text-fg">
          {t("title")}
        </h2>
        <NativeSelect
          aria-label={t("system")}
          className="w-full @min-[40rem]:w-64"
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
      </div>
      <QueryState query={exchanges}>
        {(data) => {
          const pages = Math.max(Math.ceil(data.total / data.page_size), 1);
          return data.items.length === 0 ? (
            <p className="text-sm text-fg-muted">{t("empty")}</p>
          ) : (
            <>
              <FactTable
                caption={t("title")}
                columns={[
                  { title: t("columns.when") },
                  { title: t("columns.system") },
                  { title: t("columns.what") },
                  { title: t("columns.who") },
                  { title: t("columns.outcome") },
                ]}
                rows={data.items.map((item) => ({
                  key: item.id,
                  cells: [
                    moment.format(new Date(item.created_at)),
                    tSystem(item.system),
                    t(item.operation),
                    item.requested_by,
                    <span
                      key="outcome"
                      className="flex flex-wrap justify-end gap-2 @min-[48rem]:justify-start"
                    >
                      <Mark tone={item.outcome === "ok" ? "good" : "bad"}>{t(item.outcome)}</Mark>
                      {item.simulated ? <SimulatedMark /> : null}
                    </span>,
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
