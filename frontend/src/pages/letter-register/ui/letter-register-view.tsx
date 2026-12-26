"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { LetterBoundary, useLetters, type LetterDirection } from "@/entities/letter";
import { PageHeader, TabPanel, Tabs } from "@/shared/ui";
import type { StaffArea } from "../model/area";
import { LetterList } from "./letter-list";

export function LetterRegisterView({ area }: { area: StaffArea }) {
  const t = useTranslations("pages.letter-register");
  const [tab, setTab] = useState<LetterDirection>("incoming");
  const waiting = useLetters({ waiting: true }).data?.waiting;

  return (
    <div className="flex max-w-[64rem] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageHeader
          title={t("title")}
          description={waiting === undefined ? undefined : t("lead", { count: waiting })}
        />
        <LetterBoundary />
      </div>
      <div className="flex flex-col gap-5">
        <Tabs
          label={t("tabs.label")}
          tabs={[
            { id: "incoming", label: t("tabs.incoming") },
            { id: "outgoing", label: t("tabs.outgoing") },
          ]}
          value={tab}
          onChange={setTab}
        />
        <TabPanel id={tab}>
          <LetterList key={tab} area={area} direction={tab} />
        </TabPanel>
      </div>
    </div>
  );
}
