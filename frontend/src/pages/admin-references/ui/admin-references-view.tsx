"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRequirements } from "@/entities/document";
import { useRegions, useSectors } from "@/entities/reference";
import { ReferenceManager, RequirementManager } from "@/features/reference-manage";
import { ErrorState, LoadingState, PageHeader, TabPanel, Tabs } from "@/shared/ui";

const tabs = ["sectors", "regions", "requirements"] as const;
type Tab = (typeof tabs)[number];

export function AdminReferencesView() {
  const t = useTranslations("pages.admin-references");
  const [tab, setTab] = useState<Tab>("sectors");
  const sectors = useSectors();
  const regions = useRegions();
  const requirements = useRequirements();
  const queries = { sectors, regions, requirements };
  const query = queries[tab];
  const label = (id: Tab) => {
    const count = queries[id].data?.length;
    return count === undefined ? t(`tabs.${id}`) : t("tabCount", { name: t(`tabs.${id}`), count });
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} />
      <Tabs
        label={t("title")}
        tabs={tabs.map((id) => ({ id, label: label(id) }))}
        value={tab}
        onChange={setTab}
      />
      <TabPanel id={tab}>
        {query.isPending ? <LoadingState rows={6} /> : null}
        {query.isError ? (
          <ErrorState
            error={query.error}
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : null}
        {tab === "sectors" && sectors.data ? (
          <ReferenceManager kind="sectors" items={sectors.data} />
        ) : null}
        {tab === "regions" && regions.data ? (
          <ReferenceManager kind="regions" items={regions.data} />
        ) : null}
        {tab === "requirements" && requirements.data ? (
          <RequirementManager requirements={requirements.data} />
        ) : null}
      </TabPanel>
    </div>
  );
}
