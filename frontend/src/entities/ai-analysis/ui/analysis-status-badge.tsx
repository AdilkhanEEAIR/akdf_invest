"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { AnalysisStatus } from "../model/schema";

const styles: Record<AnalysisStatus, string> = {
  pending: "bg-muted text-muted-foreground",
  running: "bg-sky-100 text-sky-900",
  succeeded: "bg-emerald-100 text-emerald-900",
  failed: "bg-red-100 text-red-900",
};

export function AnalysisStatusBadge({ status }: { status: AnalysisStatus }) {
  const t = useTranslations("entities.ai-analysis.status");
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", styles[status])}>
      {t(status)}
    </span>
  );
}
