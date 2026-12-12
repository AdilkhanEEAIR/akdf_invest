"use client";

import { useLocale, useTranslations } from "next-intl";
import { useFundConditions } from "@/entities/fund-profile";
import { ErrorState, LoadingState } from "@/shared/ui";

export function FundConditionsBlock() {
  const t = useTranslations("widgets.fund-conditions");
  const locale = useLocale();
  const conditions = useFundConditions(locale);

  return (
    <section aria-labelledby="fund-conditions-title" className="flex flex-col gap-4">
      <h2 id="fund-conditions-title" className="text-xl font-semibold tracking-tight">
        {t("title")}
      </h2>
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
        <dl className="grid gap-4 sm:grid-cols-2">
          {conditions.data.conditions.map((condition) => (
            <div key={condition.id} className="rounded-lg border bg-card p-4">
              <dt className="font-medium">{condition.title}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{condition.body}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
