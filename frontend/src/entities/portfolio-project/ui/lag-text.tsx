"use client";

import { useLocale, useTranslations } from "next-intl";
import { numberFormat } from "@/shared/lib";
import { useQuarterName } from "../lib/quarter";
import type { PortfolioSignal } from "../model/schema";

export function LagText({ signal }: { signal: PortfolioSignal }) {
  const t = useTranslations("entities.portfolio-project");
  const locale = useLocale();
  const quarter = useQuarterName();
  const percent = numberFormat(locale, { maximumFractionDigits: 0 });

  return t("lag", {
    metric: signal.metric,
    quarter: quarter(signal.period),
    deviation: percent.format(Math.abs(signal.deviation_percent)),
  });
}
