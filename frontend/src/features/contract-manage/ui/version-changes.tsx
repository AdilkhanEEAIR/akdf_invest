"use client";

import { useLocale, useTranslations } from "next-intl";
import { contractTerms, useContractChanges, type Contract } from "@/entities/contract";
import { dayFormat, numberFormat } from "@/shared/lib";
import { QueryState } from "@/shared/ui";

interface VersionChangesProps {
  contract: Contract;
  earlier: Contract;
}

export function VersionChanges({ contract, earlier }: VersionChangesProps) {
  const t = useTranslations("features.contract-manage.compare");
  const tTerms = useTranslations("entities.contract.terms");
  const locale = useLocale();
  const changes = useContractChanges(contract.id, earlier.id);
  const numbers = numberFormat(locale, { maximumFractionDigits: 2 });
  const day = dayFormat(locale);
  const text = (field: string, value: string | number | null) => {
    if (value === null || value === "") {
      return t("none");
    }
    if (typeof value === "number") {
      return numbers.format(value);
    }
    return field === "planned_exit_on" ? day(value) : value;
  };

  return (
    <QueryState query={changes} rows={3}>
      {({ items }) => {
        const known = contractTerms.flatMap((term) => items.filter((item) => item.field === term));
        return known.length === 0 ? (
          <p className="text-fg-muted">{t("same")}</p>
        ) : (
          <ul className="flex flex-col gap-5">
            {contractTerms.map((term) => {
              const change = items.find((item) => item.field === term);
              return change ? (
                <li key={term} className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-fg">{tTerms(term)}</h3>
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                    {(
                      [
                        [earlier.version_no, change.before],
                        [contract.version_no, change.after],
                      ] as const
                    ).map(([version, value]) => (
                      <div key={version} className="contents">
                        <dt className="text-fg-muted">{t("version", { version })}</dt>
                        <dd className="break-words whitespace-pre-line text-fg">
                          {text(term, value)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ) : null;
            })}
          </ul>
        );
      }}
    </QueryState>
  );
}
