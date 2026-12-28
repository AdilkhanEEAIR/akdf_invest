"use client";

import { useLocale, useTranslations } from "next-intl";
import { dateTimeFormat } from "@/shared/lib";
import { ApprovalSteps } from "@/shared/ui";
import type { LetterApproval } from "../model/schema";

interface LetterApprovalsProps {
  label: string;
  approvals: readonly LetterApproval[];
}

export function LetterApprovals({ label, approvals }: LetterApprovalsProps) {
  const t = useTranslations("entities.letter.approvals");
  const moment = dateTimeFormat(useLocale(), { dateStyle: "medium" });
  const words = (row: LetterApproval) => {
    const decision =
      row.decided_by_name && row.decided_by_name !== row.approver_name
        ? t("decidedBy", { decision: t(row.decision), name: row.decided_by_name })
        : t(row.decision);
    return row.decided_at ? `${decision}, ${moment.format(new Date(row.decided_at))}` : decision;
  };

  return (
    <ApprovalSteps
      label={label}
      rows={approvals.map((row, index) => ({
        key: `${String(index)}-${row.approver_name}`,
        name: row.approver_name,
        decision: row.decision,
        words: words(row),
        note: row.note,
      }))}
    />
  );
}
