"use client";

import { Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { activeOptions, useRegions, useSectors } from "@/entities/reference";
import { Button, Input, Label, NativeSelect, ToggleChip } from "@/shared/ui";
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
  const labelOf = (options: { value: string; label: string }[], value: string) =>
    options.find((option) => option.value === value)?.label ?? value;
  const statusOptions = filterStatuses.map((status) => ({ value: status, label: tStatus(status) }));
  const overallOptions = ruleOveralls.map((overall) => ({
    value: overall,
    label: tOverall(overall),
  }));
  const active = [
    { name: "status", label: labelOf(statusOptions, values.status) },
    { name: "sector_id", label: labelOf(references(sectors.data), values.sector_id) },
    { name: "region_id", label: labelOf(references(regions.data), values.region_id) },
    { name: "rule_overall", label: labelOf(overallOptions, values.rule_overall) },
    { name: "q", label: values.q },
  ] as const;
  const applied = active.filter((item) => values[item.name] !== "");

  return (
    <div className="flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-5 shadow-xs">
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
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
            />
            <Input
              id="filter-q"
              type="search"
              className="pl-9"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
          </div>
        </div>
        <Button type="submit" variant="outline">
          {t("search")}
        </Button>
      </form>
      <div className="grid gap-3 @min-[40rem]:grid-cols-2 @min-[64rem]:grid-cols-5">
        {select("status", statusOptions, t("any"))}
        {select("sector_id", references(sectors.data), t("any"))}
        {select("region_id", references(regions.data), t("any"))}
        {select("rule_overall", overallOptions, t("any"))}
        {select(
          "sort",
          sortKeys.map((key) => ({ value: key, label: t(`sorts.${key}`) })),
          t("defaultSort"),
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["overdue", "mine"] as const).map((name) => (
          <ToggleChip
            key={name}
            pressed={values[name]}
            onPressedChange={(pressed) => {
              change({ [name]: pressed });
            }}
          >
            {t(`fields.${name}`)}
          </ToggleChip>
        ))}
        {applied.length > 0 ? (
          <ul
            aria-label={t("applied")}
            className="flex flex-wrap items-center gap-2 @min-[40rem]:ml-auto"
          >
            {applied.map((item) => (
              <li key={item.name}>
                <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-soft py-1 pr-1 pl-3 text-sm text-fg-brand">
                  <span className="text-fg-muted">{t(`fields.${item.name}`)}:</span>
                  {item.label}
                  <button
                    type="button"
                    aria-label={t("remove", { label: item.label })}
                    className="grid size-7 place-items-center rounded-full transition-colors duration-(--duration-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-line-brand"
                    onClick={() => {
                      if (item.name === "q") {
                        setSearch("");
                      }
                      change({ [item.name]: "" });
                    }}
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
