"use client";

import { useLocale, useTranslations } from "next-intl";
import { ownershipSchema } from "@/entities/organization";
import { numberFormat } from "@/shared/lib";

export function CompanyPeople({
  snapshot,
  heading: Heading = "h2",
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
      title: t("founders"),
      rows: founders.map((item) => [
        item.full_name,
        [`${number.format(item.share_percent)}%`, item.is_beneficiary ? t("beneficiary") : null]
          .filter(Boolean)
          .join(", "),
      ]),
    },
    {
      title: t("managers"),
      rows: managers.map((item) => [item.full_name, item.position ?? t("noPosition")]),
    },
    {
      title: t("accounts"),
      rows: accounts.map((item) => [item.bank, `${item.currency}, •••• ${item.last_digits}`]),
    },
  ].filter((group) => group.rows.length > 0);
  if (groups.length === 0) {
    return null;
  }
  return groups.map((group) => (
    <section key={group.title} className="rounded-xl border border-line bg-surface p-5">
      <Heading className="mb-3 text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
        {group.title}
      </Heading>
      <dl className="flex flex-col text-sm">
        {group.rows.map(([name, value], index) => (
          <div
            key={`${String(index)}-${String(name)}`}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-4 border-t border-line py-2.5 first:border-t-0 first:pt-0"
          >
            <dt className="break-words text-fg">{name}</dt>
            <dd className="break-words text-fg-muted">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  ));
}
