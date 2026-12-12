"use client";

import { useLocale, useTranslations } from "next-intl";
import { prohibitedFlagNames, type Application } from "@/entities/application";
import { formatters, snapshotText } from "./format";

export function ApplicationFormData({ application }: { application: Application }) {
  const t = useTranslations("widgets.application-card.form");
  const locale = useLocale();
  const format = formatters(locale);
  const company = application.company_snapshot;
  const flags = application.prohibited_flags ?? {};
  const sections = [
    {
      title: t("company"),
      rows: [
        [t("fields.legal_name"), snapshotText(company, "legal_name")],
        [t("fields.inn"), snapshotText(company, "inn")],
        [t("fields.registration_date"), snapshotText(company, "registration_date")],
        [t("fields.address"), snapshotText(company, "address")],
        [t("fields.director_full_name"), snapshotText(company, "director_full_name")],
        [t("fields.contact_phone"), snapshotText(company, "contact_phone")],
        [t("fields.contact_email"), snapshotText(company, "contact_email")],
        [t("fields.employees_count"), snapshotText(company, "employees_count")],
      ],
    },
    {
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
      title: t("finance"),
      rows: [
        [t("fields.financing_type"), application.financing_type ?? "—"],
        [t("fields.own_contribution"), format.money(application.own_contribution)],
        [t("fields.other_financing"), format.money(application.other_financing)],
        [t("fields.current_annual_revenue"), format.money(application.current_annual_revenue)],
        [t("fields.projected_annual_revenue"), format.money(application.projected_annual_revenue)],
        [
          t("fields.projected_annual_net_profit"),
          format.money(application.projected_annual_net_profit),
        ],
        [t("fields.payback_months"), format.number(application.payback_months)],
        [t("fields.exit_strategy"), application.exit_strategy ?? "—"],
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {sections.map((section) => (
        <section key={section.title} className="rounded-lg border p-4">
          <h2 className="mb-3 font-semibold">{section.title}</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {section.rows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
