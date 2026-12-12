"use client";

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
import { cn } from "@/shared/lib";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";
import { ContributionChart } from "./contribution-chart";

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
  low: "border-emerald-600/40 bg-emerald-50 text-emerald-900",
  medium: "border-amber-500/40 bg-amber-50 text-amber-900",
  high: "border-destructive/40 bg-red-50 text-red-900",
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
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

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
        <p className="text-muted-foreground text-sm">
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
    <section aria-labelledby="risk-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="risk-title" className="text-xl font-semibold tracking-tight">
          {t("title")}
        </h2>
        {recalculate}
      </div>
      <p className="rounded-md border border-sky-600/30 bg-sky-50 px-3 py-2 text-sm text-sky-950">
        {t("disclaimer")}
      </p>
      <div role="status" className={cn("rounded-lg border p-4", bandStyles[data.band])}>
        <p className="text-sm">{t("probability")}</p>
        <p className="text-3xl font-semibold">{numbers.format(data.score * 100)}%</p>
        <p className="font-medium">{t(`bands.${data.band}`)}</p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-medium">{t("contributionsTitle")}</h3>
        <p className="text-muted-foreground text-sm">{t("contributionsHint")}</p>
        <ContributionChart
          rows={data.contributions.map((item) => ({
            label: label(item.feature),
            contribution: item.contribution,
          }))}
        />
        <ul className="grid gap-1 text-sm" aria-label={t("contributionsTitle")}>
          {data.contributions.map((item) => (
            <li key={item.feature} className="flex flex-wrap justify-between gap-2 border-b py-1">
              <span>
                {label(item.feature)}: {valueText(item)}
              </span>
              <span
                className={cn(
                  "font-medium",
                  item.contribution > 0 ? "text-red-700" : "text-emerald-700",
                )}
              >
                {item.contribution > 0 ? t("raises") : t("lowers")}{" "}
                {numbers.format(Math.abs(item.contribution))}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-muted-foreground text-xs">
        {t("modelLine", {
          version: data.model_version,
          base: numbers.format(data.base_value),
          auc: auc === null ? "—" : numbers.format(auc),
        })}
      </p>
    </section>
  );
}
