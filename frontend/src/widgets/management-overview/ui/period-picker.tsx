"use client";

import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { Button, Input, Label, ToggleChip } from "@/shared/ui";
import { periodKinds, presetPeriod, type PeriodChoice } from "../model/period";

interface PeriodPickerProps {
  choice: PeriodChoice;
  today: Date;
  onChange: (choice: PeriodChoice) => void;
}

export function PeriodPicker({ choice, today, onChange }: PeriodPickerProps) {
  const t = useTranslations("widgets.management-overview.period");
  const [open, setOpen] = useState(choice.kind === "custom");
  const [from, setFrom] = useState(choice.period.date_from);
  const [to, setTo] = useState(choice.period.date_to);
  const reversed = from !== "" && to !== "" && from > to;
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (from && to && !reversed) {
      onChange({ kind: "custom", period: { date_from: from, date_to: to } });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t("label")} className="flex flex-wrap gap-2">
        {periodKinds.map((kind) => (
          <ToggleChip
            key={kind}
            pressed={kind === "custom" ? open : !open && choice.kind === kind}
            onPressedChange={() => {
              setOpen(kind === "custom");
              if (kind !== "custom") {
                onChange({ kind, period: presetPeriod(kind, today) });
              }
            }}
          >
            {t(kind)}
          </ToggleChip>
        ))}
      </div>
      {open ? (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="overview-from">{t("from")}</Label>
            <Input
              id="overview-from"
              type="date"
              className="w-44"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="overview-to">{t("to")}</Label>
            <Input
              id="overview-to"
              type="date"
              className="w-44"
              value={to}
              aria-invalid={reversed}
              aria-describedby={reversed ? "overview-reversed" : undefined}
              onChange={(event) => {
                setTo(event.target.value);
              }}
            />
          </div>
          <Button type="submit" variant="outline" disabled={!from || !to || reversed}>
            {t("apply")}
          </Button>
          {reversed ? (
            <p id="overview-reversed" role="alert" className="w-full text-sm text-fg-danger">
              {t("reversed")}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
