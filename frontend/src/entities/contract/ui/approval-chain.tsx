"use client";

import { useLocale, useTranslations } from "next-intl";
import { dateTimeFormat } from "@/shared/lib";
import { ApprovalSteps } from "@/shared/ui";
import type { ContractApproval } from "../model/schema";

export function ApprovalChain({ approvals }: { approvals: readonly ContractApproval[] }) {
  const t = useTranslations("entities.contract.approvals");
  const locale = useLocale();
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const words = (row: ContractApproval) => {
    const decision =
      row.decided_by_name && row.decided_by_name !== row.approver_name
        ? t("decidedBy", { decision: t(row.decision), name: row.decided_by_name })
        : t(row.decision);
    return row.decided_at ? `${decision}, ${moment.format(new Date(row.decided_at))}` : decision;
  };

  return (
    <ApprovalSteps
      label={t("label")}
      rows={approvals.map((row) => ({
        key: String(row.position),
        name: row.approver_name ?? t("unknown"),
        decision: row.decision,
        words: words(row),
        note: row.note,
      }))}
    />
  );
}
