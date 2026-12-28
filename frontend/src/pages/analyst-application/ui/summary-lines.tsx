"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { byKind, resultOf, useAnalyses } from "@/entities/ai-analysis";
import { useRelated } from "@/entities/application";
import { useRiskScore } from "@/entities/risk-score";
import type { EvaluationResult } from "@/entities/rule-evaluation";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { liftClass, riseStyle, StateGlyph, surfaceClass, type MarkTone } from "@/shared/ui";
import { RELATED_ID } from "@/widgets/application-card";

interface SummaryLinesProps {
  applicationId: string;
  evaluation: EvaluationResult | undefined;
}

type Tone = MarkTone;

const states = { good: "done", warning: "attention", bad: "failed", info: 0.5, none: 0 } as const;

export function SummaryLines({ applicationId, evaluation }: SummaryLinesProps) {
  const t = useTranslations("pages.analyst-application.lines");
  const tOverall = useTranslations("widgets.rule-results.overall");
  const tBand = useTranslations("widgets.risk-score-panel.bands");
  const locale = useLocale();
  const risk = useRiskScore(applicationId);
  const analyses = useAnalyses(applicationId);
  const related = useRelated(applicationId, locale);
  const number = numberFormat(locale, { maximumFractionDigits: 1 });
  const card = `/analyst/applications/${applicationId}`;
  const model = analyses.data
    ? resultOf.financial_model(byKind(analyses.data).financial_model)
    : null;
  const irr = model?.base?.irr_percent ?? null;

  let rules: { tone: Tone; text: string } = { tone: "none", text: t("noRules") };
  if (evaluation) {
    const passed = evaluation.results.filter((result) => result.status === "pass").length;
    rules = {
      tone:
        evaluation.overall === "eligible"
          ? "good"
          : evaluation.overall === "not_eligible"
            ? "bad"
            : "warning",
      text: t("rules", {
        overall: tOverall(evaluation.overall),
        passed,
        total: evaluation.results.length,
      }),
    };
  }
  let riskLine: { tone: Tone; text: string } = { tone: "none", text: t("noRisk") };
  if (risk.data) {
    const tones = { low: "good", medium: "warning", high: "bad" } as const;
    riskLine = {
      tone: tones[risk.data.band],
      text: t("risk", {
        band: tBand(risk.data.band),
        percent: number.format(risk.data.score * 100),
      }),
    };
  }
  let modelLine: { tone: Tone; text: string } = { tone: "none", text: t("noModel") };
  if (model && irr !== null) {
    modelLine = {
      tone: model.below_minimum ? "bad" : "good",
      text: t(model.below_minimum ? "modelBelow" : "modelAbove", {
        irr: number.format(irr),
        minimum: number.format(model.minimum_irr_percent),
      }),
    };
  } else if (model) {
    modelLine = { tone: "warning", text: t("modelUnclear") };
  }
  const earlier = related.data?.same_company;
  const refused = earlier?.filter((item) => item.status === "rejected").length ?? 0;
  let companyLine: { tone: Tone; text: string } = { tone: "none", text: t("noHistory") };
  if (earlier?.length === 0) {
    companyLine = { tone: "none", text: t("firstTime") };
  } else if (earlier) {
    companyLine = {
      tone: refused > 0 ? "warning" : "none",
      text: t(refused > 0 ? "earlierRefused" : "earlier", { count: earlier.length, refused }),
    };
  }
  const lines = [
    { key: "rules", href: `${card}?tab=rules`, ...rules },
    { key: "risk", href: `${card}?tab=risk`, ...riskLine },
    { key: "model", href: `${card}?tab=ai`, ...modelLine },
    {
      key: "company",
      href: earlier?.length ? `${card}#${RELATED_ID}` : `${card}?tab=form`,
      ...companyLine,
    },
  ] as const;

  return (
    <ul aria-label={t("label")} className="grid gap-4 @min-[40rem]:grid-cols-2">
      {lines.map((line, index) => {
        return (
          <li key={line.key} className="rise flex" style={riseStyle(index)}>
            <Link
              href={line.href}
              className={cn(
                surfaceClass,
                liftClass,
                "group flex w-full items-start gap-3 p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
              )}
            >
              <StateGlyph tone={line.tone} state={states[line.tone]} className="mt-1" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-semibold text-fg">{t(`names.${line.key}`)}</span>
                <span className="text-sm text-fg-muted">{line.text}</span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="mt-1 size-4 shrink-0 text-fg-muted transition-[translate,color] duration-(--duration-lift) ease-out group-hover:translate-x-1 group-hover:text-fg-brand motion-reduce:transition-none"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
