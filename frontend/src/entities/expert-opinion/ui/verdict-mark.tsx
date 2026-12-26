"use client";

import { useTranslations } from "next-intl";
import { Mark } from "@/shared/ui";
import type { OpinionVerdict } from "../model/schema";

const tones = { positive: "good", with_remarks: "warning", negative: "bad" } as const;

export function VerdictMark({ verdict }: { verdict: OpinionVerdict }) {
  const t = useTranslations("entities.expert-opinion.verdicts");
  return <Mark tone={tones[verdict]}>{t(verdict)}</Mark>;
}
