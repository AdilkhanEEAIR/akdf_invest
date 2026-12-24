"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { activeOptions, useRegions, useSectors } from "@/entities/reference";
import { Button, Input, Label, NativeSelect, Sheet, ToggleChip } from "@/shared/ui";
import {
  emptyFilters,
  filterStatuses,
  ruleOveralls,
  sortKeys,
  type FilterValues,
} from "../model/filters";

interface ApplicationFiltersProps {
  values: FilterValues;
  onChange: (values: FilterValues) => void;
}

interface Option {
  value: string;
  label: string;
}

interface Chip {
  name: string;
  field: string | null;
  label: string;
  patch: Partial<FilterValues>;
}

const selects = ["status", "sector_id", "region_id", "rule_overall"] as const;
const toggles = ["overdue", "stage_overdue", "mine"] as const;

export function ApplicationFilters({ values, onChange }: ApplicationFiltersProps) {
  const t = useTranslations("features.application-filters");
  const tStatus = useTranslations("entities.application.status");
  const tOverall = useTranslations("entities.rule-evaluation.overall");
  const locale = useLocale();
  const sectors = useSectors();
  const regions = useRegions();
  const [search, setSearch] = useState(values.q);
  const [open, setOpen] = useState(false);
  const change = (patch: Partial<FilterValues>) => {
    onChange({ ...values, ...patch, page: 1 });
  };
  const references = (items: Parameters<typeof activeOptions>[0] | undefined): Option[] =>
    activeOptions(items ?? [], locale).map((item) => ({ value: item.id, label: item.name }));
  const options: Record<(typeof selects)[number], Option[]> = {
    status: filterStatuses.map((status) => ({ value: status, label: tStatus(status) })),
    sector_id: references(sectors.data),
    region_id: references(regions.data),
    rule_overall: ruleOveralls.map((overall) => ({ value: overall, label: tOverall(overall) })),
  };
  const chips: Chip[] = [
    ...selects
      .filter((name) => values[name] !== "")
      .map((name) => ({
        name,
        field: t(`fields.${name}`),
        label: options[name].find((option) => option.value === values[name])?.label ?? "…",
        patch: { [name]: "" },
      })),
    ...toggles
      .filter((name) => values[name])
      .map((name) => ({
        name,
        field: null,
        label: t(`fields.${name}`),
        patch: { [name]: false },
      })),
    ...(values.q === ""
      ? []
      : [{ name: "q", field: t("fields.q"), label: values.q, patch: { q: "" } }]),
  ];
  const count = chips.filter((chip) => chip.name !== "q").length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="relative min-w-0 flex-1 basis-60"
          onSubmit={(event) => {
            event.preventDefault();
            change({ q: search.trim() });
          }}
        >
          <Label htmlFor="filter-q" className="sr-only">
            {t("fields.q")}
          </Label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
          />
          <Input
            id="filter-q"
            type="search"
            enterKeyHint="search"
            placeholder={t("fields.q")}
            className="pl-9"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </form>
        <Button
          type="button"
          variant="outline"
          aria-label={count > 0 ? t("openCount", { count }) : t("open")}
          onClick={() => {
            setOpen(true);
          }}
        >
          <SlidersHorizontal aria-hidden="true" />
          <span className="hidden @min-[40rem]:inline">{t("open")}</span>
          {count > 0 ? (
            <span
              aria-hidden="true"
              className="grid min-w-5 place-items-center rounded-full bg-brand px-1.5 text-xs font-semibold text-fg-on-brand tabular-nums"
            >
              {count}
            </span>
          ) : null}
        </Button>
        <div className="w-full @min-[40rem]:w-56">
          <Label htmlFor="filter-sort" className="sr-only">
            {t("fields.sort")}
          </Label>
          <NativeSelect
            id="filter-sort"
            value={values.sort}
            onChange={(event) => {
              change({ sort: event.target.value });
            }}
          >
            <option value="">{t("defaultSort")}</option>
            {sortKeys.map((key) => (
              <option key={key} value={key}>
                {t(`sorts.${key}`)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <ul aria-label={t("applied")} className="flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
              <li
                key={chip.name}
                className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-full bg-brand-soft py-1 pr-1 pl-3 text-sm text-fg-brand"
              >
                {chip.field ? <span className="text-fg-muted">{chip.field}:</span> : null}
                <span className="min-w-0 truncate">{chip.label}</span>
                <button
                  type="button"
                  aria-label={t("remove", { label: chip.label })}
                  className="grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-(--duration-fast) hover:bg-surface focus-visible:outline-2 focus-visible:outline-line-brand"
                  onClick={() => {
                    if (chip.name === "q") {
                      setSearch("");
                    }
                    change(chip.patch);
                  }}
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="link"
            className="h-auto px-1 py-1"
            onClick={() => {
              setSearch("");
              onChange({ ...emptyFilters, sort: values.sort });
            }}
          >
            {t("reset")}
          </Button>
        </div>
      ) : null}
      <Sheet open={open} onOpenChange={setOpen} title={t("open")} closeLabel={t("close")}>
        <div className="flex flex-col gap-5">
          {selects.map((name) => (
            <div key={name} className="flex flex-col gap-2">
              <Label htmlFor={`filter-${name}`}>{t(`fields.${name}`)}</Label>
              <NativeSelect
                id={`filter-${name}`}
                value={values[name]}
                onChange={(event) => {
                  change({ [name]: event.target.value });
                }}
              >
                <option value="">{t("any")}</option>
                {options[name].map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {toggles.map((name) => (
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
          </div>
          <Button
            type="button"
            onClick={() => {
              setOpen(false);
            }}
          >
            {t("done")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
