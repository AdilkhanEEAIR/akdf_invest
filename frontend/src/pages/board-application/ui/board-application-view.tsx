"use client";

import { ChevronDown } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApplication, type Application } from "@/entities/application";
import { useCompanyLinks } from "@/entities/company-link";
import { useConclusion, type Conclusion } from "@/entities/conclusion";
import { DecisionView, useDecision } from "@/entities/decision";
import { useApplicationOpinions, type OpinionVerdict } from "@/entities/expert-opinion";
import { useRiskScore } from "@/entities/risk-score";
import { useLatestEvaluation } from "@/entities/rule-evaluation";
import { useVoting } from "@/entities/voting";
import { ReturnToAnalystButton } from "@/features/board-vote";
import { CompanyChecks } from "@/features/company-check";
import { DecisionForm } from "@/features/decision-make";
import { ProjectQuestions } from "@/features/project-question";
import { cn, numberFormat } from "@/shared/lib";
import {
  Button,
  ErrorState,
  Panel,
  Skeleton,
  StateGlyph,
  surfaceClass,
  wellClass,
} from "@/shared/ui";
import { ApplicationPassport, ApplicationSummary, CompanyPeople } from "@/widgets/application-card";
import { LinkList } from "@/widgets/company-links";
import { OpinionList } from "@/widgets/expert-opinions";
import { ReportsPanel } from "@/widgets/reports-panel";
import { ReviewPath } from "@/widgets/review-path";
import { RiskScorePanel } from "@/widgets/risk-score-panel";
import { RuleResults } from "@/widgets/rule-results";
import { ClosedRounds, VotingPanel } from "@/widgets/voting-panel";

const DECISION_ID = "decision-panel";

type Tone = "good" | "warning" | "bad" | "none";

const signs = { good: "done", warning: "attention", bad: "attention", none: 0 } as const;

interface GroundProps {
  title: string;
  state?: string;
  tone?: Tone;
  open?: boolean;
  children: ReactNode;
}

function Ground({ title, state, tone, open = false, children }: GroundProps) {
  return (
    <details open={open} className={cn(surfaceClass, "group/ground")}>
      <summary className="flex min-h-18 cursor-pointer list-none items-center gap-4 rounded-xl px-5 py-4 transition-colors duration-(--duration-fast) group-open/ground:rounded-b-none hover:bg-page focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-line-brand @min-[40rem]:px-6 [&::-webkit-details-marker]:hidden">
        {tone ? <StateGlyph tone={tone} state={signs[tone]} className="size-7" /> : null}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-serif text-lg font-semibold text-fg">{title}</span>
          {state ? <span className="text-sm text-fg-muted">{state}</span> : null}
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-tile">
          <ChevronDown
            aria-hidden="true"
            className="size-5 text-fg transition-transform duration-(--duration-fast) group-open/ground:rotate-180"
          />
        </span>
      </summary>
      <div className="border-t border-line p-5 @min-[40rem]:p-6">{children}</div>
    </details>
  );
}

function Memo({ conclusion }: { conclusion: Conclusion | null | undefined }) {
  const t = useTranslations("pages.board-application");
  const text = "leading-relaxed whitespace-pre-line text-fg";
  const side = (key: "for" | "risks", value: string | null, tone: "good" | "warning") => (
    <Panel
      id={`memo-${key}`}
      heading="h3"
      title={
        <span className="flex items-center gap-2.5">
          <StateGlyph tone={tone} state={signs[tone]} className="size-6" />
          {t(key)}
        </span>
      }
    >
      <p className={value ? text : "text-fg-muted"}>{value ?? t("notGiven")}</p>
    </Panel>
  );

  if (!conclusion) {
    return (
      <Panel id="memo-title" title={t("conclusion")}>
        <p className="text-fg-muted">{t("noConclusion")}</p>
      </Panel>
    );
  }
  return (
    <section aria-labelledby="memo-title" className="flex flex-col gap-5">
      <h2 id="memo-title" className="sr-only">
        {t("conclusion")}
      </h2>
      {conclusion.strengths || conclusion.risks ? (
        <div className="grid gap-5 @min-[48rem]:grid-cols-2">
          {side("for", conclusion.strengths, "good")}
          {side("risks", conclusion.risks, "warning")}
        </div>
      ) : null}
      <Panel id="memo-why" heading="h3" title={t("why")}>
        <p className={text}>{conclusion.summary}</p>
        {conclusion.conditions ? (
          <div className={cn(wellClass, "flex flex-col gap-1.5")}>
            <h4 className="font-semibold text-fg">{t("conditions")}</h4>
            <p className={text}>{conclusion.conditions}</p>
          </div>
        ) : null}
      </Panel>
    </section>
  );
}

function useOffScreen(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!active || !element || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      setAway(entries.some((entry) => !entry.isIntersecting));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [active]);

  return [ref, active && away] as const;
}

export function BoardApplicationView({ applicationId }: { applicationId: string }) {
  const application = useApplication(applicationId);

  if (application.isPending) {
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <div className="grid gap-7 @min-[80rem]:grid-cols-[minmax(0,1fr)_25rem]">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    );
  }
  if (application.isError) {
    return (
      <ErrorState
        error={application.error}
        onRetry={() => {
          void application.refetch();
        }}
      />
    );
  }
  return <DecisionMemo application={application.data} />;
}

function DecisionMemo({ application: data }: { application: Application }) {
  const t = useTranslations("pages.board-application");
  const tOverall = useTranslations("widgets.rule-results.overall");
  const tBand = useTranslations("widgets.risk-score-panel.bands");
  const locale = useLocale();
  const evaluation = useLatestEvaluation(data.id, locale, false);
  const conclusion = useConclusion(data.id);
  const voting = useVoting(data.id);
  const risk = useRiskScore(data.id);
  const companyLinks = useCompanyLinks(data.id);
  const opinions = useApplicationOpinions(data.id);
  const decided = data.status === "approved" || data.status === "rejected";
  const decision = useDecision(data.id, decided);
  const [now] = useState(() => new Date());
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const number = numberFormat(locale, { maximumFractionDigits: 1 });
  const rounds = voting.data?.rounds ?? [];
  const links = (companyLinks.data?.items ?? []).filter((item) => item.match !== "rejected");
  const openRound = rounds.find((round) => round.closed_at === null);
  const alone = data.status === "committee" && voting.isSuccess && !openRound;
  const acting = alone || openRound?.can_vote === true;
  const [panelRef, panelAway] = useOffScreen(acting);

  let recommendation: string | undefined;
  if (conclusion.data) {
    const { proposed_amount: amount, proposed_share_percent: share } = conclusion.data;
    const terms = typeof amount === "number" && typeof share === "number";
    recommendation = t("recommends", {
      kind: conclusion.data.recommendation,
      terms: terms ? "yes" : "no",
      amount: terms ? money.format(amount) : "",
      share: terms ? number.format(share) : "",
    });
  } else if (conclusion.isSuccess) {
    recommendation = t("noRecommendation");
  }

  const rules = evaluation.data;
  const passed = rules?.results.filter((result) => result.status === "pass").length ?? 0;
  const rulesTone: Tone = !rules
    ? "none"
    : rules.overall === "eligible"
      ? "good"
      : rules.overall === "not_eligible"
        ? "bad"
        : "warning";
  const received = opinions.data?.items.filter((item) => item.verdict !== null) ?? [];
  const count = (verdict: OpinionVerdict) =>
    received.filter((item) => item.verdict === verdict).length;
  const negative = count("negative");
  const remarks = count("with_remarks");
  const riskTones = { low: "good", medium: "warning", high: "bad" } as const;

  return (
    <div className="grid gap-x-7 gap-y-8 @min-[80rem]:grid-cols-[minmax(0,1fr)_25rem] @min-[80rem]:grid-rows-[auto_auto_1fr]">
      <div className="min-w-0 @min-[80rem]:col-span-2">
        <ApplicationPassport
          application={data}
          parent={{ label: t("back"), href: "/board/queue" }}
          now={now}
          note={recommendation}
          path={data.current_stage ? <ReviewPath applicationId={data.id} /> : null}
        />
      </div>
      <div className="min-w-0 @min-[80rem]:col-start-1 @min-[80rem]:row-start-2">
        {conclusion.isPending ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : (
          <Memo conclusion={conclusion.data} />
        )}
      </div>
      <div
        id={DECISION_ID}
        ref={panelRef}
        className="min-w-0 scroll-mt-24 @min-[80rem]:col-start-2 @min-[80rem]:row-span-2 @min-[80rem]:row-start-2"
      >
        <div className="flex flex-col gap-4 @min-[80rem]:sticky @min-[80rem]:top-24">
          {decision.data ? <DecisionView decision={decision.data} /> : null}
          {openRound ? <VotingPanel application={data} round={openRound} /> : null}
          {alone ? (
            <>
              <DecisionForm application={data} />
              <ReturnToAnalystButton application={data} />
            </>
          ) : null}
          {data.status === "committee" && voting.isPending ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : null}
          {voting.isError ? (
            <ErrorState
              error={voting.error}
              onRetry={() => {
                void voting.refetch();
              }}
            />
          ) : null}
        </div>
      </div>
      <section
        aria-labelledby="grounds-title"
        className="flex min-w-0 flex-col gap-4 @min-[80rem]:col-start-1 @min-[80rem]:row-start-3 @min-[80rem]:self-start"
      >
        <h2 id="grounds-title" className="font-serif text-xl font-semibold text-fg">
          {t("grounds.title")}
        </h2>
        {received.length > 0 ? (
          <Ground
            title={t("grounds.experts")}
            tone={negative > 0 ? "bad" : remarks > 0 ? "warning" : "good"}
            open={negative > 0}
            state={t("grounds.expertsState", {
              positive: count("positive"),
              remarks,
              negative,
            })}
          >
            <OpinionList opinions={received} />
          </Ground>
        ) : null}
        <Ground
          title={t("grounds.rules")}
          tone={rulesTone}
          open={rules !== undefined && rules !== null && rules.overall !== "eligible"}
          state={
            rules
              ? t("grounds.rulesState", {
                  overall: tOverall(rules.overall),
                  passed,
                  total: rules.results.length,
                })
              : t("grounds.noRules")
          }
        >
          {rules ? (
            <RuleResults evaluation={rules} dense />
          ) : (
            <p className="text-sm text-fg-muted">{t("grounds.noRules")}</p>
          )}
        </Ground>
        <Ground
          title={t("grounds.risk")}
          tone={risk.data ? riskTones[risk.data.band] : "none"}
          open={risk.data?.band === "high"}
          state={
            risk.data
              ? t("grounds.riskState", {
                  band: tBand(risk.data.band),
                  percent: number.format(risk.data.score * 100),
                })
              : t("grounds.noRisk")
          }
        >
          <RiskScorePanel applicationId={data.id} canRecalculate={false} />
        </Ground>
        <Ground title={t("grounds.about")}>
          <div className="flex flex-col gap-6">
            <ApplicationSummary application={data} heading="h3" />
            <CompanyPeople snapshot={data.company_snapshot} heading="h3" />
            <CompanyChecks applicationId={data.id} canAsk={false} heading="h3" />
          </div>
        </Ground>
        {links.length > 0 ? (
          <Ground
            title={t("grounds.links")}
            state={t("grounds.linksState", { count: links.length })}
          >
            <LinkList
              items={links}
              label={t("grounds.links")}
              applicationHref={(id) => `/board/applications/${id}`}
            />
          </Ground>
        ) : null}
        <Ground title={t("grounds.questions")} state={t("grounds.questionsState")}>
          <ProjectQuestions applicationId={data.id} />
        </Ground>
        <Ground title={t("grounds.documents")}>
          <div className="flex flex-col gap-8">
            <ReportsPanel applicationId={data.id} canGenerate={false} />
            <ClosedRounds
              rounds={rounds}
              applicationId={data.id}
              protocolHref={`/board/applications/${data.id}#reports-title`}
            />
          </div>
        </Ground>
      </section>
      {panelAway ? (
        <div
          data-bottom-bar
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface p-3 @min-[48rem]:hidden"
        >
          <Button asChild className="w-full">
            <a href={`#${DECISION_ID}`}>{t(alone ? "toDecision" : "toVote")}</a>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
