"use client";

import { useTranslations } from "next-intl";
import { useSystems } from "@/entities/integration";
import { ApiKeys } from "@/features/api-key-manage";
import { PageHeader, QueryState } from "@/shared/ui";
import { ExchangeJournal } from "./exchange-journal";
import { SystemRow } from "./system-row";

export function AdminIntegrationsView() {
  const t = useTranslations("pages.admin-integrations");
  const systems = useSystems();

  return (
    <div className="flex max-w-[64rem] flex-col gap-10">
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} description={t("lead")} />
        <QueryState query={systems} rows={6}>
          {({ items }) => (
            <ul className="flex flex-col border-b border-line">
              {items.map((state) => (
                <SystemRow key={state.system} state={state} />
              ))}
            </ul>
          )}
        </QueryState>
      </div>
      <ApiKeys />
      <ExchangeJournal />
    </div>
  );
}
