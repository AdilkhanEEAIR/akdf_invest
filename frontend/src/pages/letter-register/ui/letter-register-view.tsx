"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { LetterBoundary, useLetters, type LetterDirection } from "@/entities/letter";
import { LetterSheet } from "@/features/letter-process";
import { useRouter } from "@/shared/i18n";
import { Button, PageHeader, TabPanel, Tabs } from "@/shared/ui";
import type { StaffArea } from "../model/area";
import { LetterExecutionReport } from "./letter-execution";
import { LetterList } from "./letter-list";

type RegisterTab = LetterDirection | "execution";

export function LetterRegisterView({ area }: { area: StaffArea }) {
  const t = useTranslations("pages.letter-register");
  const [tab, setTab] = useState<RegisterTab>("incoming");
  const [late, setLate] = useState(false);
  const direction: LetterDirection = tab === "outgoing" ? "outgoing" : "incoming";
  const [adding, setAdding] = useState(false);
  const router = useRouter();
  const registrar = area !== "board";
  const waiting = useLetters({ waiting: true }).data?.waiting;

  return (
    <div className="flex max-w-[64rem] flex-col gap-6">
      <div className="flex flex-col gap-2">
        <PageHeader
          title={t("title")}
          description={waiting === undefined ? undefined : t("lead", { count: waiting })}
          actions={
            registrar && tab !== "execution" ? (
              <Button
                type="button"
                onClick={() => {
                  setAdding(true);
                }}
              >
                {t(tab === "outgoing" ? "draft" : "register")}
              </Button>
            ) : undefined
          }
        />
        <LetterBoundary />
      </div>
      <div className="flex flex-col gap-5">
        <Tabs
          label={t("tabs.label")}
          tabs={[
            { id: "incoming", label: t("tabs.incoming") },
            { id: "outgoing", label: t("tabs.outgoing") },
            { id: "execution", label: t("tabs.execution") },
          ]}
          value={tab}
          onChange={(next) => {
            setLate(false);
            setTab(next);
          }}
        />
        <TabPanel id={tab}>
          {tab === "execution" ? (
            <LetterExecutionReport
              onShowOverdue={() => {
                setLate(true);
                setTab("incoming");
              }}
            />
          ) : (
            <LetterList key={tab} area={area} direction={tab} startOverdue={late} />
          )}
        </TabPanel>
      </div>
      {registrar ? (
        <LetterSheet
          open={adding}
          onOpenChange={setAdding}
          direction={direction}
          withApplications={area === "analyst"}
          onSaved={(letter) => {
            router.push(`/${area}/letters/${letter.id}`);
          }}
        />
      ) : null}
    </div>
  );
}
