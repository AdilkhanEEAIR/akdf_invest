"use client";

import { useLocale, useTranslations } from "next-intl";
import { ApprovalChain, ContractLinks, useContractsToApprove } from "@/entities/contract";
import { DecideButtons } from "@/features/contract-decide";
import { dateTimeFormat, numberFormat } from "@/shared/lib";
import { EmptyState, PageHeader, QueryState } from "@/shared/ui";

export function ContractsToApprovePage() {
  const t = useTranslations("pages.contracts-to-approve");
  const tEntity = useTranslations("entities.contract");
  const locale = useLocale();
  const contracts = useContractsToApprove();
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  return (
    <div className="flex max-w-[60rem] flex-col gap-6">
      <PageHeader title={t("title")} description={t("lead")} />
      <QueryState query={contracts}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState title={t("empty")} description={t("emptyHint")} illustration={null} />
          ) : (
            <ul className="flex flex-col border-t border-line">
              {items.map((contract) => (
                <li key={contract.id} className="flex flex-col gap-3 border-b border-line py-5">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-semibold break-words text-fg">{contract.project_title}</h2>
                    <p className="text-sm text-fg-muted">
                      {[
                        tEntity(`kinds.${contract.kind}`),
                        t("version", { version: contract.version_no }),
                        money.format(contract.terms.amount),
                      ].join(" · ")}
                    </p>
                    <p className="text-sm text-fg-muted">
                      {t("sent", {
                        name: contract.created_by ?? "",
                        date: moment.format(new Date(contract.created_at)),
                      })}
                    </p>
                  </div>
                  <ContractLinks contract={contract} />
                  <ApprovalChain approvals={contract.approvals} />
                  <DecideButtons contract={contract} />
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </div>
  );
}
