import {
  BookOpenText,
  ChartNoAxesCombined,
  FileDiff,
  Landmark,
  ListChecks,
  ScanSearch,
  Tags,
  type LucideIcon,
} from "lucide-react";
import type { AnalysisKind } from "@/entities/ai-analysis";
import { cn } from "@/shared/lib";

export const kindIcons: Record<AnalysisKind, LucideIcon> = {
  summary: BookOpenText,
  financial_model: ChartNoAxesCombined,
  bank_statement: Landmark,
  completeness: ListChecks,
  classification: Tags,
  extraction: ScanSearch,
  comparison: FileDiff,
};

export function KindTile({ kind, flagged }: { kind: AnalysisKind; flagged: boolean }) {
  const Icon = kindIcons[kind];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl",
        flagged ? "bg-warning-soft text-fg-warning" : "bg-brand-soft text-fg-brand",
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}
