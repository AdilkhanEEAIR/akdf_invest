"use client";

import { ListChecks } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ObligationRow, useObligations, type Obligation } from "@/entities/obligation";
import { Button, Panel, QueryState, Sheet, useToast } from "@/shared/ui";
import { ProofForm } from "./proof-form";

const waiting: readonly Obligation["status"][] = ["open", "breached"];

export function OwnObligations({ projectId, active }: { projectId: string; active: boolean }) {
  const t = useTranslations("features.obligation-submit");
  const toast = useToast();
  const list = useObligations(projectId);
  const [opened, setOpened] = useState<Obligation | null>(null);

  return (
    <Panel id="own-obligations" title={t("heading")} icon={ListChecks}>
      <QueryState query={list}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="text-fg-muted">{t("empty")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((item) => (
                <ObligationRow key={item.id} item={item} forCompany>
                  {active && waiting.includes(item.status) ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={item.overdue || item.note ? "default" : "outline"}
                      aria-label={t("proveNamed", { title: item.title })}
                      onClick={() => {
                        setOpened(item);
                      }}
                    >
                      {t("prove")}
                    </Button>
                  ) : null}
                </ObligationRow>
              ))}
            </ul>
          )
        }
      </QueryState>
      <Sheet
        open={opened !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOpened(null);
          }
        }}
        title={opened?.title ?? ""}
        closeLabel={t("close")}
      >
        {opened ? (
          <ProofForm
            item={opened}
            onSaved={() => {
              setOpened(null);
              toast.show({ title: t("sent"), tone: "success" });
            }}
          />
        ) : null}
      </Sheet>
    </Panel>
  );
}
