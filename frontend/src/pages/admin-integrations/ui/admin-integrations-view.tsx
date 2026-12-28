"use client";

import { useTranslations } from "next-intl";
import { useSystems } from "@/entities/integration";
import { ApiKeys } from "@/features/api-key-manage";
import { PageHeader, QueryState } from "@/shared/ui";
import { ExchangeJournal } from "./exchange-journal";
import { SystemCard } from "./system-card";

export function AdminIntegrationsView() {
  const t = useTranslations("pages.admin-integrations");
  const systems = useSystems();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <PageHeader title={t("title")} description={t("lead")} />
        <QueryState query={systems} rows={6}>
          {({ items }) => (
            <ul data-row="2" className="card-grid grid gap-5">
              {items.map((state, index) => (
                <SystemCard key={state.system} state={state} index={index} />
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
