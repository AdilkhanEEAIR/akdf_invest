"use client";

import { useLocale, useTranslations } from "next-intl";
import { numberParameter, useFundConditions, type FundConditions } from "@/entities/fund-profile";
import { localizedName, useSectors } from "@/entities/reference";
import { ErrorState, LoadingState } from "@/shared/ui";
import { DealPanel, type FinancingType } from "./deal-panel";
import { DecisionCard } from "./decision-card";
import { TermCard } from "./term-card";

type Condition = FundConditions["conditions"][number];
type Prohibited = "defense_dual_use" | "gambling" | "forced_or_child_labor" | "political_parties";

function isFinancingType(value: string): value is FinancingType {
  return value === "equity" || value === "loan" || value === "grant";
}

function isProhibited(value: string): value is Prohibited {
  return (
    value === "defense_dual_use" ||
    value === "gambling" ||
    value === "forced_or_child_labor" ||
    value === "political_parties"
  );
}

function codes(value: string[] | number | undefined): string[] {
  return Array.isArray(value) ? value : [];
}

function SectorTags({ sectorCodes, fallback }: { sectorCodes: string[]; fallback: string }) {
  const locale = useLocale();
  const sectors = useSectors();
  const names = sectorCodes.flatMap((code) => {
    const sector = sectors.data?.find((item) => item.code === code);
    return sector ? [{ code, name: localizedName(sector, locale) }] : [];
  });

  if (names.length === 0) {
    return <p className="text-fg-muted">{fallback}</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2">
      {names.map((item) => (
        <li
          key={item.code}
          className="rounded-full border border-line-brand-soft bg-brand-subtle px-3 py-1.5 text-sm font-medium text-fg-brand"
        >
          {item.name}
        </li>
      ))}
    </ul>
  );
}

function ProhibitedList({
  activityCodes,
  fallback,
}: {
  activityCodes: string[];
  fallback: string;
}) {
  const t = useTranslations("widgets.fund-conditions.prohibited");
  const known = activityCodes.filter(isProhibited);

  if (known.length === 0) {
    return <p className="text-fg-muted">{fallback}</p>;
  }
  return (
    <ul className="flex flex-col gap-2">
      {known.map((code) => (
        <li key={code} className="flex gap-3 text-fg">
          <span
            aria-hidden="true"
            className="mt-[0.7em] h-0.5 w-3 shrink-0 rounded-full bg-brand"
          />
          {t(code)}
        </li>
      ))}
    </ul>
  );
}

function OtherConditions({ items, data }: { items: Condition[]; data: FundConditions }) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="grid rounded-2xl border border-line bg-surface @min-[48rem]:grid-cols-2">
      {items.map((condition) => (
        <div
          key={condition.id}
          className="flex flex-col gap-4 border-line p-6 not-first:border-t @min-[40rem]:p-8 @min-[48rem]:not-first:border-t-0 @min-[48rem]:even:border-l @min-[48rem]:[&:nth-child(n+3)]:border-t"
        >
          <h3 className="font-semibold text-fg">{condition.title}</h3>
          {condition.id === "sectors" ? (
            <SectorTags
              sectorCodes={codes(data.parameters.priority_sector_codes)}
              fallback={condition.body}
            />
          ) : condition.id === "prohibited" ? (
            <ProhibitedList
              activityCodes={codes(data.parameters.prohibited_activity_codes)}
              fallback={condition.body}
            />
          ) : (
            <p className="text-fg-muted">{condition.body}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function ConditionsView({ data }: { data: FundConditions }) {
  const share = numberParameter(data.parameters, "max_fund_share_percent");
  const term = numberParameter(data.parameters, "max_investment_term_months");
  const financing = codes(data.parameters.allowed_financing_types).filter(isFinancingType);
  const body = (id: string) => data.conditions.find((condition) => condition.id === id)?.body;
  const drawn = new Set(["decision"]);
  if (share !== null) {
    drawn.add("share");
    drawn.add("financing");
  }
  if (term !== null) {
    drawn.add("term");
  }
  const others = data.conditions.filter((condition) => !drawn.has(condition.id));

  return (
    <div className="flex flex-col gap-4">
      {share !== null ? (
        <DealPanel
          share={share}
          currency={data.currency}
          minAmount={numberParameter(data.parameters, "min_investment_amount")}
          maxAmount={numberParameter(data.parameters, "max_investment_amount")}
          financing={financing}
          financingNote={body("financing")}
          shareNote={body("share")}
        />
      ) : null}
      <div className="grid gap-4 @min-[48rem]:grid-cols-2">
        {term !== null ? (
          <TermCard
            months={term}
            decisionMonths={data.decision_deadline_months}
            note={body("term")}
          />
        ) : null}
        <DecisionCard months={data.decision_deadline_months} note={body("decision")} />
      </div>
      <OtherConditions items={others} data={data} />
    </div>
  );
}

export function FundConditionsBlock() {
  const t = useTranslations("widgets.fund-conditions");
  const locale = useLocale();
  const conditions = useFundConditions(locale);

  return (
    <section
      id="fund-conditions"
      aria-labelledby="fund-conditions-title"
      className="flex scroll-mt-24 flex-col gap-8"
    >
      <div className="flex flex-col gap-3 @min-[64rem]:flex-row @min-[64rem]:items-end @min-[64rem]:justify-between @min-[64rem]:gap-16">
        <h2
          id="fund-conditions-title"
          className="font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl"
        >
          {t("title")}
        </h2>
        <p className="max-w-md text-lg text-fg-muted">{t("lead")}</p>
      </div>
      {conditions.isPending ? <LoadingState rows={4} /> : null}
      {conditions.isError ? (
        <ErrorState
          error={conditions.error}
          onRetry={() => {
            void conditions.refetch();
          }}
        />
      ) : null}
      {conditions.data ? <ConditionsView data={conditions.data} /> : null}
    </section>
  );
}
