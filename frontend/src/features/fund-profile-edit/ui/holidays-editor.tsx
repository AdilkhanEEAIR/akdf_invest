"use client";

import { Plus, Trash2 } from "lucide-react";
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
  const duplicate = next !== "" && holidays.includes(next);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-muted">{t("note")}</p>
      {holidays.length === 0 ? (
        <p className="rounded-xl bg-sunken px-3 py-2 text-sm text-fg-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {holidays.map((day, index) => {
            const error = errorOf(`config.holidays.${String(index)}`);
            return (
              <li
                key={day}
                className="flex min-h-11 items-center justify-between gap-3 border-b border-line text-sm text-fg last:border-b-0"
              >
                <span className="flex flex-col">
                  <time dateTime={day}>{date.format(new Date(`${day}T00:00:00Z`))}</time>
                  {error ? <span className="text-xs text-fg-danger">{error}</span> : null}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("remove", { date: date.format(new Date(`${day}T00:00:00Z`)) })}
                  onClick={() => {
                    onChange(holidays.filter((item) => item !== day));
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            );
          })}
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
