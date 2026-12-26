"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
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
    <ol aria-label={label} className="flex flex-col gap-2 text-sm">
      {approvals.map((row, index) => (
        <li key={`${String(index)}-${row.approver_name}`} className="flex flex-col gap-0.5">
          <span className="flex flex-wrap gap-x-2">
            <span className="text-fg">{`${String(row.position)}. ${row.approver_name}`}</span>
            <span
              className={cn(
                row.decision === "approved" && "text-fg-success",
                row.decision === "returned" && "font-semibold text-fg-danger",
                row.decision === "pending" && "text-fg-muted",
              )}
            >
              {words(row)}
            </span>
          </span>
          {row.note ? (
            <span className="break-words whitespace-pre-line text-fg">{row.note}</span>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
