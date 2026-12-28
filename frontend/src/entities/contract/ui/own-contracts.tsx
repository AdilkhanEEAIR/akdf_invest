"use client";

import { FileSignature } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { insetClass, Panel, QueryState } from "@/shared/ui";
import { useContracts } from "../api/contract-api";
import { ContractLinks } from "./contract-links";
import { ContractMark } from "./contract-mark";

export function OwnContracts({ projectId }: { projectId: string }) {
  const t = useTranslations("entities.contract");
  const contracts = useContracts(projectId);
  return (
    <Panel id="own-contracts" title={t("heading")} icon={FileSignature}>
      <QueryState query={contracts} rows={2}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="text-fg-muted">{t("ownEmpty")}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((contract) => (
                <li key={contract.id} className={cn(insetClass, "flex flex-col gap-1.5")}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="font-semibold text-fg">{t(`kinds.${contract.kind}`)}</p>
                    <ContractMark status={contract.status} />
                  </div>
                  <ContractLinks contract={contract} />
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </Panel>
  );
}
