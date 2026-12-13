import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { OverallResult } from "../model/schema";

const tones: Record<OverallResult, string> = {
  eligible: "bg-success-soft text-fg-success",
  eligible_with_warnings: "bg-warning-soft text-fg-warning",
  not_eligible: "bg-danger-soft text-fg-danger",
};

export function OverallBadge({ overall }: { overall: OverallResult | null }) {
  const t = useTranslations("entities.rule-evaluation.overall");
  if (!overall) {
    return null;
  }
  return (
    <span
      data-overall={overall}
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[overall],
      )}
    >
      {t(overall)}
    </span>
  );
}
