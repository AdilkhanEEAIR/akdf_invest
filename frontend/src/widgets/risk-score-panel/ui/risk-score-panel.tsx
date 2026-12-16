"use client";

import { ScanText, TrendingDown, TrendingUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { localizedName, useSectors } from "@/entities/reference";
import {
  rocAuc,
  useRiskModel,
  useRiskScore,
  type Contribution,
  type RiskBand,
} from "@/entities/risk-score";
import { RecalculateRiskButton } from "@/features/risk-score-recalculate";
import { cn, numberFormat } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ContributionChart } from "./contribution-chart";
import { RiskGauge } from "./risk-gauge";

const featureNames = [
  "fund_share",
  "log_requested_amount",
  "investment_term_months",
  "payback_to_term_ratio",
  "company_age_years",
  "log_employees_count",
  "revenue_to_cost_ratio",
  "projected_margin",
  "revenue_growth_ratio",
  "own_contribution_share",
  "log_cost_per_job",
  "is_priority_sector",
  "sector",
] as const;

const bandStyles: Record<RiskBand, string> = {
  low: "bg-success-soft text-fg-success",
  medium: "bg-warning-soft text-fg-warning",
  high: "bg-danger-soft text-fg-danger",
};

function isFeature(value: string): value is (typeof featureNames)[number] {
  return featureNames.some((name) => name === value);
}

interface RiskScorePanelProps {
  applicationId: string;
  canRecalculate: boolean;
}

export function RiskScorePanel({ applicationId, canRecalculate }: RiskScorePanelProps) {
  const t = useTranslations("widgets.risk-score-panel");
  const locale = useLocale();
  const score = useRiskScore(applicationId);
  const model = useRiskModel();
  const sectors = useSectors();
  const numbers = numberFormat(locale, { maximumFractionDigits: 2 });

  if (score.isPending || model.isPending) {
    return <LoadingState rows={6} />;
  }
  if (score.isError || model.isError) {
    const error = score.error ?? model.error;
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          void score.refetch();
          void model.refetch();
        }}
      />
    );
  }

  const label = (feature: string) => (isFeature(feature) ? t(`features.${feature}`) : feature);
  const valueText = (item: Contribution) => {
    if (typeof item.value === "string") {
      const sector = (sectors.data ?? []).find((entry) => entry.code === item.value);
      return sector ? localizedName(sector, locale) : item.value;
    }
    if (item.feature === "is_priority_sector") {
      return item.value === 1 ? t("yes") : t("no");
    }
    if (item.feature === "fund_share" || item.feature === "own_contribution_share") {
      return `${numbers.format(item.value * 100)}%`;
    }
    return numbers.format(item.value);
  };
  const recalculate = canRecalculate ? (
    <RecalculateRiskButton applicationId={applicationId} />
  ) : null;

  if (model.data === null && score.data === null) {
    return (
      <section className="flex flex-col gap-3">
        <EmptyState title={t("noModel")} />
        <p className="text-fg-muted text-sm">
          {t("trainHint")}{" "}
          <code className="font-mono">uv run python -m app.cli train-risk-model</code>
        </p>
      </section>
    );
  }
  if (score.data === null) {
    return (
      <section className="flex flex-col items-start gap-3">
        <EmptyState title={t("noScore")} />
        {recalculate}
      </section>
    );
  }

  const data = score.data;
  const auc = model.data ? rocAuc(model.data) : null;

  return (
    <section aria-labelledby="risk-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="risk-title" className="text-2xl font-semibold tracking-tight text-fg">
          {t("title")}
        </h2>
        {recalculate}
      </div>
      <p className="flex items-start gap-2 rounded-xl bg-info-soft px-4 py-3 text-sm text-fg-info">
        <ScanText aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t("disclaimer")}
      </p>
      <div className="grid gap-5 @min-[64rem]:grid-cols-[18rem_minmax(0,1fr)]">
        <div
          role="status"
          className="flex flex-col items-center gap-4 self-start rounded-xl border-2 border-line-card bg-surface p-6 text-center shadow-xs"
        >
          <p className="text-sm text-fg-muted">{t("probability")}</p>
          <RiskGauge
            value={data.score}
            band={data.band}
            percent={`${numbers.format(data.score * 100)}%`}
          />
          <p className={cn("rounded-full px-3 py-1 text-sm font-semibold", bandStyles[data.band])}>
            {t(`bands.${data.band}`)}
          </p>
        </div>
        <div className="flex flex-col gap-2 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs">
          <h3 className="font-semibold text-fg">{t("contributionsTitle")}</h3>
          <p className="text-sm text-fg-muted">{t("contributionsHint")}</p>
          <ContributionChart
            rows={data.contributions.map((item) => ({
              label: label(item.feature),
              contribution: item.contribution,
            }))}
          />
          <ul className="grid gap-1 text-sm" aria-label={t("contributionsTitle")}>
            {data.contributions.map((item) => (
              <li
                key={item.feature}
                className="flex flex-wrap justify-between gap-2 border-b border-line py-2 last:border-b-0"
              >
                <span>
                  {label(item.feature)}: {valueText(item)}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 font-medium tabular-nums",
                    item.contribution > 0 ? "text-fg-danger" : "text-fg-success",
                  )}
                >
                  {item.contribution > 0 ? (
                    <TrendingUp aria-hidden="true" className="size-4" />
                  ) : (
                    <TrendingDown aria-hidden="true" className="size-4" />
                  )}
                  {item.contribution > 0 ? t("raises") : t("lowers")}{" "}
                  {numbers.format(Math.abs(item.contribution))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="text-xs text-fg-muted">
        {t("modelLine", {
          version: data.model_version,
          base: numbers.format(data.base_value),
          auc: auc === null ? "—" : numbers.format(auc),
        })}
      </p>
    </section>
  );
}
