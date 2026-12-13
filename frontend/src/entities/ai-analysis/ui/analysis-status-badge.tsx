"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { AnalysisStatus } from "../model/schema";

const styles: Record<AnalysisStatus, string> = {
  pending: "bg-sunken text-fg-muted",
  running: "bg-info-soft text-fg-info",
  succeeded: "bg-success-soft text-fg-success",
  failed: "bg-danger-soft text-fg-danger",
};

export function AnalysisStatusBadge({ status }: { status: AnalysisStatus }) {
  const t = useTranslations("entities.ai-analysis.status");
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        styles[status],
      )}
    >
      {t(status)}
    </span>
  );
}
