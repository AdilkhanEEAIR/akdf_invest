"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { ObligationRow, useObligations, type Obligation } from "@/entities/obligation";
import { Button, QueryState, Sheet, useToast } from "@/shared/ui";
import { ProofForm } from "./proof-form";

const waiting: readonly Obligation["status"][] = ["open", "breached"];

export function OwnObligations({ projectId, active }: { projectId: string; active: boolean }) {
  const t = useTranslations("features.obligation-submit");
  const toast = useToast();
  const list = useObligations(projectId);
  const [opened, setOpened] = useState<Obligation | null>(null);

  return (
    <section aria-labelledby="own-obligations" className="flex flex-col gap-3">
      <h2 id="own-obligations" className="text-lg font-semibold text-fg">
        {t("heading")}
      </h2>
      <QueryState query={list}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="text-fg-muted">{t("empty")}</p>
          ) : (
            <ul className="flex flex-col border-t border-line">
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
    </section>
  );
}
