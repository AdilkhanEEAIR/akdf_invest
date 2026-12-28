"use client";

import { useLocale, useTranslations } from "next-intl";
import { useDocumentItems } from "@/entities/document";
import { numberParameter, useFundConditions } from "@/entities/fund-profile";
import { cn, numberFormat } from "@/shared/lib";
import { wellClass } from "@/shared/ui";
import { DESCRIPTION_MIN } from "../model/project-schema";
import { requiredDocuments } from "../model/readiness";
import { AsideTitle } from "./step-shell";

interface NextNeedsProps {
  applicationId: string;
  step: "company" | "project";
}

export function NextNeeds({ applicationId, step }: NextNeedsProps) {
  const t = useTranslations("features.application-wizard");
  const locale = useLocale();
  const conditions = useFundConditions(locale);
  const documents = useDocumentItems(applicationId);
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const parameters = conditions.data?.parameters;
  const min = numberParameter(parameters, "min_investment_amount");
  const max = numberParameter(parameters, "max_investment_amount");
  const share = numberParameter(parameters, "max_fund_share_percent");
  const own = numberParameter(parameters, "min_own_contribution_percent");
  const finance =
    min !== null && max !== null && share !== null && own !== null
      ? t("needs.financeLimits", {
          min: money.format(min),
          max: money.format(max),
          share: number.format(share),
          own: number.format(own),
        })
      : t("needs.finance");
  const names = documents.data
    ? requiredDocuments(documents.data.items).required.map((item) => item.requirement.name)
    : [];
  const files =
    names.length > 0
      ? new Intl.ListFormat(locale, { type: "conjunction" }).format(names)
      : t("needs.documents");
  const rows = [
    ...(step === "company"
      ? [["project", t("needs.project", { min: DESCRIPTION_MIN })] as const]
      : []),
    ["finance", finance] as const,
    ["documents", files] as const,
  ];

  return (
    <div className="flex flex-col gap-4">
      <AsideTitle>{t("needs.title")}</AsideTitle>
      <dl className="flex flex-col gap-3 text-sm">
        {rows.map(([name, text]) => (
          <div key={name} className={cn(wellClass, "flex flex-col gap-1")}>
            <dt className="font-semibold text-fg">{t(`steps.${name}`)}</dt>
            <dd className="text-fg-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
