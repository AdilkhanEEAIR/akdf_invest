"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { portfolioKeys } from "@/entities/portfolio-project";
import { addCashflow, cashflowKinds, type CashflowKind } from "@/entities/project-return";
import { isoDay } from "@/shared/lib";
import { Button, FormError, InputField, SelectField, useErrorMessage } from "@/shared/ui";

interface CashflowFormProps {
  projectId: string;
  investedAt: string;
  hasTranches: boolean;
  onSaved: () => void;
}

export function CashflowForm({ projectId, investedAt, hasTranches, onSaved }: CashflowFormProps) {
  const t = useTranslations("features.portfolio-exit");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const kinds = cashflowKinds.filter((kind) => kind !== "investment" || !hasTranches);
  const [today] = useState(() => isoDay(new Date()));
  const [kind, setKind] = useState<CashflowKind>("dividend");
  const [paidOn, setPaidOn] = useState(today);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      addCashflow(projectId, {
        kind,
        paid_on: paidOn,
        amount: Number(amount),
        note: note.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });
  const value = Number(amount);
  const errors = {
    date: paidOn >= investedAt && paidOn <= today ? undefined : t("flow.dateError"),
    amount: Number.isInteger(value) && value > 0 ? undefined : t("flow.amountError"),
  };
  const shown = checked ? errors : null;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!errors.date && !errors.amount) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <SelectField
        id="flow-kind"
        label={t("flow.kind")}
        value={kind}
        options={kinds.map((item) => ({ value: item, label: t(`kinds.${item}`) }))}
        onValue={(next) => {
          setKind(kinds.find((item) => item === next) ?? "other");
        }}
      />
      <InputField
        id="flow-date"
        type="date"
        min={investedAt}
        max={today}
        label={t("flow.date")}
        value={paidOn}
        onValue={setPaidOn}
        error={shown?.date}
      />
      <InputField
        id="flow-amount"
        type="number"
        min={1}
        step={1}
        label={t("flow.amount")}
        value={amount}
        onValue={setAmount}
        error={shown?.amount}
      />
      <InputField
        id="flow-note"
        label={t("flow.note")}
        value={note}
        onValue={setNote}
        maxLength={500}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("flow.save")}
      </Button>
    </form>
  );
}
