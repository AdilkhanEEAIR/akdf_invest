"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, numberFormat } from "@/shared/lib";
import { tileClass, Panel, QueryState } from "@/shared/ui";
import { useContracts } from "../api/contract-api";
import { ContractLinks } from "./contract-links";
import { ContractMark } from "./contract-mark";

export function OwnContracts({ projectId }: { projectId: string }) {
  const t = useTranslations("entities.contract");
  const locale = useLocale();
  const contracts = useContracts(projectId);
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const share = numberFormat(locale, { maximumFractionDigits: 1 });
  return (
    <Panel id="own-contracts" title={t("heading")}>
      <QueryState query={contracts} rows={2}>
        {({ items }) =>
          items.length === 0 ? (
            <p className="text-fg-muted">{t("ownEmpty")}</p>
          ) : (
            <ul data-row="2" className="card-grid grid gap-4">
              {items.map((contract) => (
                <li
                  key={contract.id}
                  className={cn(tileClass, "flex flex-col justify-between gap-5 p-5")}
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-serif text-xl leading-7 font-semibold text-fg">
                        {t(`kinds.${contract.kind}`)}
                      </p>
                      <p className="text-sm text-fg-muted">
                        {t("ownTerms", {
                          amount: money.format(contract.terms.amount),
                          share: share.format(contract.terms.share_percent),
                        })}
                      </p>
                    </div>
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
