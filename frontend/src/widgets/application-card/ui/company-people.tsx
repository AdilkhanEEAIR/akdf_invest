"use client";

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
      title: t("managers"),
      rows: managers.map((item) => [item.full_name, item.position ?? t("noPosition")]),
    },
    {
      key: "accounts",
      title: t("accounts"),
      rows: accounts.map((item) => [item.bank, `${item.currency}, •••• ${item.last_digits}`]),
    },
  ].filter((group) => group.rows.length > 0);
  if (groups.length === 0) {
    return null;
  }
  return groups.map((group) => (
    <Panel key={group.key} id={`people-${group.key}`} title={group.title} heading={heading}>
      <ul className="flex flex-col gap-3 text-sm">
        {group.rows.map(([name, value], index) => (
          <li key={`${String(index)}-${String(name)}`} className="flex items-center gap-3">
            {group.key === "accounts" ? null : (
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-full bg-sunken text-xs font-semibold text-fg"
              >
                {initialsOf(String(name))}
              </span>
            )}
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
