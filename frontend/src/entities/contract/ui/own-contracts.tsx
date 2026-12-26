"use client";

import { useTranslations } from "next-intl";
import { QueryState } from "@/shared/ui";
import { useContracts } from "../api/contract-api";
import { ContractLinks } from "./contract-links";
import { ContractMark } from "./contract-mark";

export function OwnContracts({ projectId }: { projectId: string }) {
  const t = useTranslations("entities.contract");
  const contracts = useContracts(projectId);
  return (
    <section aria-labelledby="own-contracts" className="flex flex-col gap-3">
      <h2 id="own-contracts" className="text-lg font-semibold text-fg">
        {t("heading")}
      </h2>
      <QueryState query={contracts} rows={2}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="text-fg-muted">{t("ownEmpty")}</p>
          ) : (
            <ul className="flex flex-col border-t border-line">
              {items.map((contract) => (
                <li key={contract.id} className="flex flex-col gap-1.5 border-b border-line py-4">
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
    </section>
  );
}
