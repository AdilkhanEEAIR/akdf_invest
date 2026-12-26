"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
import type { ContractApproval } from "../model/schema";

export function ApprovalChain({ approvals }: { approvals: readonly ContractApproval[] }) {
  const t = useTranslations("entities.contract.approvals");
  const locale = useLocale();
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const words = (row: ContractApproval) =>
    row.decided_by_name && row.decided_by_name !== row.approver_name
      ? t("decidedBy", { decision: t(row.decision), name: row.decided_by_name })
      : t(row.decision);
  return (
    <ol aria-label={t("label")} className="flex flex-col gap-1.5 text-sm">
      {approvals.map((row) => (
        <li key={row.position} className="flex flex-col gap-0.5">
          <span className="flex flex-wrap gap-x-2">
            <span className="text-fg">
              {`${String(row.position)}. ${row.approver_name ?? t("unknown")}`}
            </span>
            <span
              className={cn(
                row.decision === "approved" && "text-fg-success",
                row.decision === "returned" && "font-semibold text-fg-danger",
                row.decision === "pending" && "text-fg-muted",
              )}
            >
              {row.decided_at
                ? `${words(row)}, ${moment.format(new Date(row.decided_at))}`
                : t(row.decision)}
            </span>
          </span>
          {row.note ? (
            <span className="max-w-[44rem] break-words whitespace-pre-line text-fg">
              {row.note}
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
