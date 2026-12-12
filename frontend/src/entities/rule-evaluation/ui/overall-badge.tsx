import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { OverallResult } from "../model/schema";

const tones: Record<OverallResult, string> = {
  eligible: "bg-emerald-100 text-emerald-900",
  eligible_with_warnings: "bg-amber-100 text-amber-900",
  not_eligible: "bg-red-100 text-red-900",
};

export function OverallBadge({ overall }: { overall: OverallResult | null }) {
  const t = useTranslations("entities.rule-evaluation.overall");
  if (!overall) {
    return null;
  }
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", tones[overall])}>
      {t(overall)}
    </span>
  );
}
