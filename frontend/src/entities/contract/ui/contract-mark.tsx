"use client";

import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { ContractStatus } from "../model/schema";

const tones: Record<ContractStatus, MarkTone> = {
  draft: "none",
  on_approval: "info",
  approved: "good",
  signed: "good",
  cancelled: "none",
};

export function ContractMark({ status }: { status: ContractStatus }) {
  const t = useTranslations("entities.contract.statuses");
  return <Mark tone={tones[status]}>{t(status)}</Mark>;
}
