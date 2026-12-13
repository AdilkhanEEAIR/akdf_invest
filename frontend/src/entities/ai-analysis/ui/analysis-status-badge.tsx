"use client";

import { Check, Clock, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { Spinner } from "@/shared/ui";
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
        "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap",
        styles[status],
      )}
    >
      {status === "running" ? <Spinner className="size-3" /> : null}
      {status === "pending" ? <Clock aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      {status === "succeeded" ? <Check aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      {status === "failed" ? <X aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      {t(status)}
    </span>
  );
}
