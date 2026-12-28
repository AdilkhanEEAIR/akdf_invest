import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { OverallResult } from "../model/schema";

const tones: Record<OverallResult, MarkTone> = {
  eligible: "good",
  eligible_with_warnings: "warning",
  not_eligible: "bad",
};

export function OverallBadge({ overall }: { overall: OverallResult | null }) {
  const t = useTranslations("entities.rule-evaluation.overall");
  return overall ? <Mark tone={tones[overall]}>{t(overall)}</Mark> : null;
}
