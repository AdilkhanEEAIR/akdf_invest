"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { activeOptions, useRegions, useSectors } from "@/entities/reference";
import { Button, Input, Label, NativeSelect } from "@/shared/ui";
import { filterStatuses, ruleOveralls, sortKeys, type FilterValues } from "../model/filters";

interface ApplicationFiltersProps {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
}

export function ApplicationFilters({ values, onChange }: ApplicationFiltersProps) {
  const t = useTranslations("features.application-filters");
  const tStatus = useTranslations("entities.application.status");
  const tOverall = useTranslations("entities.rule-evaluation.overall");
  const locale = useLocale();
  const sectors = useSectors();
  const regions = useRegions();
  const [search, setSearch] = useState(values.q);
  const change = (patch: Partial<FilterValues>) => {
    onChange({ ...values, ...patch, page: 1 });
  };

  const select = (
    name: "status" | "sector_id" | "region_id" | "rule_overall" | "sort",
    options: { value: string; label: string }[],
    emptyLabel: string,
  ) => (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`filter-${name}`}>{t(`fields.${name}`)}</Label>
      <NativeSelect
        id={`filter-${name}`}
        value={values[name]}
        onChange={(event) => {
          change({ [name]: event.target.value });
        }}
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
  const references = (items: Parameters<typeof activeOptions>[0] | undefined) =>
    activeOptions(items ?? [], locale).map((item) => ({ value: item.id, label: item.name }));

  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4">
      <form
        role="search"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          change({ q: search });
        }}
      >
        <div className="flex min-w-64 flex-1 flex-col gap-1">
          <Label htmlFor="filter-q">{t("fields.q")}</Label>
          <Input
            id="filter-q"
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </div>
        <Button type="submit" variant="outline">
          {t("search")}
        </Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {select(
          "status",
          filterStatuses.map((status) => ({ value: status, label: tStatus(status) })),
          t("any"),
        )}
        {select("sector_id", references(sectors.data), t("any"))}
        {select("region_id", references(regions.data), t("any"))}
        {select(
          "rule_overall",
          ruleOveralls.map((overall) => ({ value: overall, label: tOverall(overall) })),
          t("any"),
        )}
        {select(
          "sort",
          sortKeys.map((key) => ({ value: key, label: t(`sorts.${key}`) })),
          t("defaultSort"),
        )}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {(["overdue", "mine"] as const).map((name) => (
          <label key={name} className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4"
              checked={values[name]}
              onChange={(event) => {
                change({ [name]: event.target.checked });
              }}
            />
            {t(`fields.${name}`)}
          </label>
        ))}
      </div>
    </div>
  );
}
