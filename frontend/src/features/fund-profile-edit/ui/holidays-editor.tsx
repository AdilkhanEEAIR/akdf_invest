"use client";

import { Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { dateTimeFormat } from "@/shared/lib";
import { Button, fieldA11yProps, FormField, Input } from "@/shared/ui";

interface HolidaysEditorProps {
  holidays: string[];
  onChange: (holidays: string[]) => void;
  errorOf: (field: string) => string | undefined;
}

export function HolidaysEditor({ holidays, onChange, errorOf }: HolidaysEditorProps) {
  const t = useTranslations("features.fund-profile-edit.holidays");
  const locale = useLocale();
  const [next, setNext] = useState("");
  const date = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const monthName = dateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const duplicate = next !== "" && holidays.includes(next);
  const months = new Map<string, { day: string; index: number }[]>();
  holidays.forEach((day, index) => {
    const key = day.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), { day, index }]);
  });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">{t("note")}</p>
      {holidays.length === 0 ? (
        <p className="rounded-xl bg-sunken px-3 py-2 text-sm text-fg-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col">
          {[...months.entries()].map(([month, days]) => (
            <li
              key={month}
              className="grid gap-2 border-t border-line py-3 @min-[48rem]:grid-cols-[11rem_minmax(0,1fr)]"
            >
              <span className="pt-1 text-sm font-medium text-fg first-letter:uppercase">
                {monthName.format(new Date(`${month}-01T00:00:00Z`))}
              </span>
              <ul className="flex flex-wrap gap-2">
                {days.map(({ day, index }) => {
                  const error = errorOf(`config.holidays.${String(index)}`);
                  const label = date.format(new Date(`${day}T00:00:00Z`));
                  return (
                    <li key={day} className="flex flex-col gap-1">
                      <span className="inline-flex h-9 items-center gap-1 rounded-full border border-line-field bg-surface pr-1 pl-3 text-sm text-fg tabular-nums">
                        <time dateTime={day}>{Number(day.slice(8))}</time>
                        <button
                          type="button"
                          aria-label={t("remove", { date: label })}
                          className="inline-flex size-7 items-center justify-center rounded-full text-fg-muted transition-colors duration-(--duration-fast) hover:bg-danger-soft hover:text-fg-danger focus-visible:outline-2 focus-visible:outline-line-brand"
                          onClick={() => {
                            onChange(holidays.filter((item) => item !== day));
                          }}
                        >
                          <X aria-hidden="true" className="size-4" />
                        </button>
                      </span>
                      {error ? <span className="text-xs text-fg-danger">{error}</span> : null}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <FormField
          id="holiday-new"
          label={t("date")}
          error={duplicate ? t("duplicate") : undefined}
        >
          <Input
            {...fieldA11yProps("holiday-new", duplicate ? t("duplicate") : undefined)}
            type="date"
            value={next}
            onChange={(event) => {
              setNext(event.target.value);
            }}
          />
        </FormField>
        <Button
          type="button"
          variant="outline"
          disabled={next === "" || duplicate}
          onClick={() => {
            onChange([...holidays, next].sort());
            setNext("");
          }}
        >
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
    </div>
  );
}
