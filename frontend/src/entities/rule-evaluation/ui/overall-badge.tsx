import { Check, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { OverallResult } from "../model/schema";

const tones: Record<OverallResult, string> = {
  eligible: "bg-success-soft text-fg-success",
  eligible_with_warnings: "bg-warning-soft text-fg-warning",
  not_eligible: "bg-danger-soft text-fg-danger",
};

const icons: Record<OverallResult, LucideIcon> = {
  eligible: Check,
  eligible_with_warnings: TriangleAlert,
  not_eligible: X,
};

export function OverallBadge({ overall }: { overall: OverallResult | null }) {
  const t = useTranslations("entities.rule-evaluation.overall");
  if (!overall) {
    return null;
  }
  const Icon = icons[overall];
  return (
    <span
      data-overall={overall}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap",
        tones[overall],
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {t(overall)}
    </span>
  );
}
