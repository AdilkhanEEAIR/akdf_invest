"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useObligations } from "@/entities/obligation";
import { portfolioKeys } from "@/entities/portfolio-project";
import { createTranche, updateTranche, type Tranche } from "@/entities/tranche";
import { numberFormat } from "@/shared/lib";
import { Button, FormError, InputField, useErrorMessage } from "@/shared/ui";

const MIN_PURPOSE = 3;

interface TrancheFormProps {
  projectId: string;
  item: Tranche | null;
  left: number;
  onSaved: () => void;
}

export function TrancheForm({ projectId, item, left, onSaved }: TrancheFormProps) {
  const t = useTranslations("features.tranche-manage.form");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const obligations = useObligations(projectId);
  const [amount, setAmount] = useState(item ? String(item.amount) : "");
  const [purpose, setPurpose] = useState(item?.purpose ?? "");
  const [planned, setPlanned] = useState(item?.planned_on ?? "");
  const [linked, setLinked] = useState<string[]>(() => item?.conditions.map((row) => row.id) ?? []);
  const [checked, setChecked] = useState(false);
  const money = numberFormat(locale, { maximumFractionDigits: 0 });
  const save = useMutation({
    mutationFn: () => {
      const body = {
        amount: Number(amount),
        purpose: purpose.trim(),
        planned_on: planned,
        obligation_ids: linked,
      };
      return item ? updateTranche(item.id, body) : createTranche(projectId, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });
  const value = Number(amount);
  const errors = {
    amount:
      !Number.isInteger(value) || value <= 0
        ? t("amountRequired")
        : value > left
          ? t("tooMuch", { left: money.format(left) })
          : undefined,
    purpose: purpose.trim().length < MIN_PURPOSE ? t("purposeRequired") : undefined,
    planned: planned ? undefined : t("plannedRequired"),
  };
  const shown = checked ? errors : null;
  const options = (obligations.data?.items ?? []).filter(
    (row) => row.kind !== "before_funding" && (row.status !== "waived" || linked.includes(row.id)),
  );

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!errors.amount && !errors.purpose && !errors.planned) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <InputField
        id="tranche-amount"
        type="number"
        inputMode="numeric"
        min={1}
        step={1}
        label={t("amount")}
        hint={t("left", { left: money.format(left) })}
        value={amount}
        onValue={setAmount}
        error={shown?.amount}
      />
      <InputField
        id="tranche-purpose"
        label={t("purpose")}
        value={purpose}
        onValue={setPurpose}
        maxLength={500}
        error={shown?.purpose}
      />
      <InputField
        id="tranche-planned"
        type="date"
        label={t("planned")}
        value={planned}
        onValue={setPlanned}
        error={shown?.planned}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1 text-sm font-semibold text-fg">{t("conditions")}</legend>
        <p className="text-sm text-fg-muted">{t("conditionsHint")}</p>
        {options.map((row) => (
          <label key={row.id} className="flex min-h-9 cursor-pointer items-start gap-2.5 text-fg">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0 accent-(--bg-accent)"
              checked={linked.includes(row.id)}
              onChange={(event) => {
                setLinked(
                  event.target.checked ? [...linked, row.id] : linked.filter((id) => id !== row.id),
                );
              }}
            />
            <span className="min-w-0 break-words">{row.title}</span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t(item ? "save" : "add")}
      </Button>
    </form>
  );
}
