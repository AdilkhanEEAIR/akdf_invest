"use client";

import { Building2, Coins, Sprout } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { prohibitedFlagNames, type Application } from "@/entities/application";
import { Panel } from "@/shared/ui";
import { CompanyPeople } from "./company-people";
import { formatters, snapshotText } from "./format";

export function ApplicationFormData({ application }: { application: Application }) {
  const t = useTranslations("widgets.application-card.form");
  const locale = useLocale();
  const format = formatters(locale);
  const company = application.company_snapshot;
  const registered = company?.registration_date;
  const flags = application.prohibited_flags ?? {};
  const sections = [
    {
      key: "company",
      icon: Building2,
      title: t("company"),
      rows: [
        [t("fields.legal_name"), snapshotText(company, "legal_name")],
        [t("fields.inn"), snapshotText(company, "inn")],
        [
          t("fields.registration_date"),
          typeof registered === "string" ? format.day(registered) : "—",
        ],
        [t("fields.address"), snapshotText(company, "address")],
        [t("fields.director_full_name"), snapshotText(company, "director_full_name")],
        [t("fields.contact_phone"), snapshotText(company, "contact_phone")],
        [t("fields.contact_email"), snapshotText(company, "contact_email")],
        [t("fields.employees_count"), snapshotText(company, "employees_count")],
      ],
    },
    {
      key: "project",
      icon: Sprout,
      title: t("project"),
      rows: [
        [t("fields.planned_start_date"), format.day(application.planned_start_date)],
        [t("fields.implementation_months"), format.number(application.implementation_months)],
        [
          t("fields.prohibited"),
          prohibitedFlagNames.some((name) => flags[name]) ? t("yes") : t("no"),
        ],
      ],
    },
    {
      key: "finance",
      icon: Coins,
      title: t("finance"),
      rows: [
        [
          t("fields.financing_type"),
          application.financing_type ? t(`financingTypes.${application.financing_type}`) : "—",
        ],
        [t("fields.own_contribution"), format.money(application.own_contribution)],
        [t("fields.other_financing"), format.money(application.other_financing)],
        [t("fields.current_annual_revenue"), format.money(application.current_annual_revenue)],
        [t("fields.projected_annual_revenue"), format.money(application.projected_annual_revenue)],
        [
          t("fields.projected_annual_net_profit"),
          format.money(application.projected_annual_net_profit),
        ],
        [t("fields.payback_months"), format.number(application.payback_months)],
        [
          t("fields.exit_strategy"),
          application.exit_strategy ? t(`exitStrategies.${application.exit_strategy}`) : "—",
        ],
      ],
    },
  ];

  return (
    <div className="grid items-start gap-4 @min-[80rem]:grid-cols-2">
      {sections.map((section) => (
        <Panel
          key={section.key}
          id={`form-${section.key}`}
          title={section.title}
          icon={section.icon}
        >
          <dl className="flex flex-col text-sm">
            {section.rows.map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4 border-t border-line py-2.5 first:border-t-0 first:pt-0"
              >
                <dt className="text-fg-muted">{label}</dt>
                <dd className="font-medium break-words text-fg">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      ))}
      <CompanyPeople snapshot={company} />
    </div>
  );
}
