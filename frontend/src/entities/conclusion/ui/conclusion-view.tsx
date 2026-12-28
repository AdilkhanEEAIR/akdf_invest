"use client";

import { useTranslations } from "next-intl";
import type { Conclusion } from "../model/schema";

export function ConclusionView({ conclusion }: { conclusion: Conclusion }) {
  const t = useTranslations("entities.conclusion");
  const rows = [
    ["summary", conclusion.summary],
    ["strengths", conclusion.strengths],
    ["risks", conclusion.risks],
    ["conditions", conclusion.conditions],
  ] as const;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-6 text-sm shadow-slab">
      <p className="font-semibold">
        {t("recommendation")}: {t(`recommendations.${conclusion.recommendation}`)}
      </p>
      <dl className="flex flex-col gap-2">
        {rows.map(([key, value]) =>
          value ? (
            <div key={key}>
              <dt className="text-fg-muted">{t(key)}</dt>
              <dd className="whitespace-pre-line">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </div>
  );
}
