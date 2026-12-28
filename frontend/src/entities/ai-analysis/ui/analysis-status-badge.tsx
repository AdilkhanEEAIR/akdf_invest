"use client";

import { useTranslations } from "next-intl";
import { Mark, Spinner } from "@/shared/ui";
import type { AnalysisStatus } from "../model/schema";

const tones = { pending: "none", succeeded: "good", failed: "bad" } as const;

export function AnalysisStatusBadge({ status }: { status: AnalysisStatus }) {
  const t = useTranslations("entities.ai-analysis.status");
  if (status === "running") {
    return (
      <span
        data-status={status}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-fg"
      >
        <Spinner className="size-3.5 text-fg-brand" />
        {t(status)}
      </span>
    );
  }
  return (
    <Mark tone={tones[status]} status={status}>
      {t(status)}
    </Mark>
  );
}
