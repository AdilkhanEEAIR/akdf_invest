"use client";

import { useLocale, useTranslations } from "next-intl";
import { useFundConditions, type FundConditions } from "@/entities/fund-profile";
import { ErrorState, LoadingState } from "@/shared/ui";

type FinancingType = "equity" | "loan" | "grant";

function isFinancingType(value: string): value is FinancingType {
  return value === "equity" || value === "loan" || value === "grant";
}

function KeyFigures({ data }: { data: FundConditions }) {
  const t = useTranslations("widgets.fund-conditions.figures");
  const share = data.parameters.max_fund_share_percent;
  const term = data.parameters.max_investment_term_months;
  const financing = data.parameters.allowed_financing_types;
  const figures: { key: string; label: string; value: string }[] = [];

  if (typeof share === "number") {
    figures.push({
      key: "share",
      label: t("shareLabel"),
      value: t("shareValue", { value: share }),
    });
  }
  if (typeof term === "number") {
    figures.push({ key: "term", label: t("termLabel"), value: t("termValue", { value: term }) });
  }
  if (Array.isArray(financing) && financing.length > 0) {
    const names = financing.filter(isFinancingType).map((type) => t(`financing.${type}`));
    if (names.length > 0) {
      figures.push({ key: "financing", label: t("financingLabel"), value: names.join(", ") });
    }
  }
  figures.push({
    key: "decision",
    label: t("decisionLabel"),
    value: t("decisionValue", { value: data.decision_deadline_months }),
  });

  return (
    <dl aria-label={t("label")} className="grid gap-x-8 gap-y-6 @min-[40rem]:grid-cols-2">
      {figures.map((figure) => (
        <div key={figure.key} className="flex flex-col-reverse gap-1 border-t border-line pt-4">
          <dt className="text-sm text-fg-muted">{figure.label}</dt>
          <dd className="font-serif text-4xl font-semibold text-fg-brand">{figure.value}</dd>
        </div>
      ))}
    </dl>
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
      className="grid scroll-mt-24 gap-10 @min-[64rem]:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] @min-[64rem]:gap-16"
    >
      <div className="flex flex-col gap-3">
        <h2
          id="fund-conditions-title"
          className="font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl"
        >
          {t("title")}
        </h2>
        <p className="text-lg text-fg-muted">{t("lead")}</p>
      </div>
      <div className="flex flex-col gap-10">
        {conditions.isPending ? <LoadingState rows={4} /> : null}
        {conditions.isError ? (
          <ErrorState
            error={conditions.error}
            onRetry={() => {
              void conditions.refetch();
            }}
          />
        ) : null}
        {conditions.data ? (
          <>
            <KeyFigures data={conditions.data} />
            <dl className="flex flex-col">
              {conditions.data.conditions.map((condition) => (
                <div
                  key={condition.id}
                  className="grid gap-1 border-t border-line py-5 last:border-b @min-[40rem]:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] @min-[40rem]:gap-8"
                >
                  <dt className="font-semibold text-fg">{condition.title}</dt>
                  <dd className="text-fg-muted">{condition.body}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : null}
      </div>
    </section>
  );
}
