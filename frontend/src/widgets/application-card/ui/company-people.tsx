"use client";

import { Briefcase, Landmark, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ownershipSchema } from "@/entities/organization";
import { numberFormat } from "@/shared/lib";
import { initialsOf, Panel } from "@/shared/ui";

export function CompanyPeople({
  snapshot,
  heading = "h2",
}: {
  snapshot: unknown;
  heading?: "h2" | "h3";
}) {
  const t = useTranslations("widgets.application-card.people");
  const locale = useLocale();
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const parsed = ownershipSchema.safeParse(snapshot);
  if (!parsed.success) {
    return null;
  }
  const { founders, managers, accounts } = parsed.data;
  const groups = [
    {
      key: "founders",
      icon: Users,
      title: t("founders"),
      rows: founders.map((item) => [
        item.full_name,
        [`${number.format(item.share_percent)}%`, item.is_beneficiary ? t("beneficiary") : null]
          .filter(Boolean)
          .join(", "),
      ]),
    },
    {
      key: "managers",
      icon: Briefcase,
      title: t("managers"),
      rows: managers.map((item) => [item.full_name, item.position ?? t("noPosition")]),
    },
    {
      key: "accounts",
      icon: Landmark,
      title: t("accounts"),
      rows: accounts.map((item) => [item.bank, `${item.currency}, •••• ${item.last_digits}`]),
    },
  ].filter((group) => group.rows.length > 0);
  if (groups.length === 0) {
    return null;
  }
  return groups.map((group) => (
    <Panel
      key={group.key}
      id={`people-${group.key}`}
      title={group.title}
      icon={group.icon}
      heading={heading}
    >
      <ul className="flex flex-col gap-3 text-sm">
        {group.rows.map(([name, value], index) => (
          <li key={`${String(index)}-${String(name)}`} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-fg-brand"
            >
              {group.key === "accounts" ? (
                <Landmark className="size-4" />
              ) : (
                initialsOf(String(name))
              )}
            </span>
            <div className="min-w-0">
              <p className="font-semibold break-words text-fg">{name}</p>
              <p className="break-words text-fg-muted">{value}</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  ));
}
