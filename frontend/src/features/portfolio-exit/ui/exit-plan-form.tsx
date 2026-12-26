"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { portfolioKeys } from "@/entities/portfolio-project";
import { exitWays, saveExitPlan, type ExitPlan, type ExitWay } from "@/entities/project-return";
import { numberFormat } from "@/shared/lib";
import {
  Button,
  FormError,
  Input,
  InputField,
  SelectField,
  TextareaField,
  useErrorMessage,
} from "@/shared/ui";
import { yearlySchedule } from "../lib/schedule";

const MAX_COUNT = 30;

interface Row {
  key: number;
  due_on: string;
  amount: string;
}

interface ExitPlanFormProps {
  projectId: string;
  investedAt: string;
  plannedExit: string;
  plan: ExitPlan | null;
  onSaved: () => void;
}

export function ExitPlanForm({
  projectId,
  investedAt,
  plannedExit,
  plan,
  onSaved,
}: ExitPlanFormProps) {
  const t = useTranslations("features.portfolio-exit");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [way, setWay] = useState<ExitWay>(plan?.way ?? "founders_buyback");
  const [plannedOn, setPlannedOn] = useState(plan?.planned_on ?? plannedExit);
  const [note, setNote] = useState(plan?.note ?? "");
  const [rows, setRows] = useState<Row[]>(
    () =>
      plan?.payments.map((payment, key) => ({
        key,
        due_on: payment.due_on,
        amount: String(payment.amount),
      })) ?? [],
  );
  const [nextKey, setNextKey] = useState(rows.length);
  const [total, setTotal] = useState("");
  const [firstYear, setFirstYear] = useState("");
  const [count, setCount] = useState("4");
  const [checked, setChecked] = useState(false);
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const save = useMutation({
    mutationFn: () =>
      saveExitPlan(projectId, {
        way,
        planned_on: plannedOn,
        note: note.trim() || null,
        payments: rows.map((row) => ({ due_on: row.due_on, amount: Number(row.amount) })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });
  const goodRow = (row: Row) =>
    row.due_on > investedAt && Number.isInteger(Number(row.amount)) && Number(row.amount) > 0;
  const goodDate = plannedOn > investedAt;
  const sum = rows.reduce((value, row) => value + (Number(row.amount) || 0), 0);
  const parts = Number(count);
  const canCalculate =
    goodDate &&
    Number.isInteger(Number(total)) &&
    Number(total) >= parts &&
    /^\d{4}$/.test(firstYear) &&
    Number.isInteger(parts) &&
    parts >= 1 &&
    parts <= MAX_COUNT;
  const change = (key: number, patch: Partial<Row>) => {
    setRows(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (goodDate && rows.every(goodRow)) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <SelectField
        id="exit-way"
        label={t("plan.way")}
        value={way}
        options={exitWays.map((item) => ({ value: item, label: t(`ways.${item}`) }))}
        onValue={(next) => {
          setWay(exitWays.find((item) => item === next) ?? "other");
        }}
      />
      <InputField
        id="exit-plan-date"
        type="date"
        label={t("plan.date")}
        hint={t("plan.dateHint")}
        value={plannedOn}
        onValue={setPlannedOn}
        error={checked && !goodDate ? t("plan.dateError") : undefined}
      />
      <fieldset className="flex flex-col gap-3 rounded-lg bg-sunken p-4">
        <legend className="float-left pb-1 text-sm font-semibold text-fg">
          {t("schedule.title")}
        </legend>
        <p className="clear-both text-sm text-fg-muted">{t("schedule.hint")}</p>
        <InputField
          id="schedule-total"
          type="number"
          min={1}
          label={t("schedule.total")}
          value={total}
          onValue={setTotal}
        />
        <div className="grid grid-cols-2 gap-3">
          <InputField
            id="schedule-year"
            type="number"
            label={t("schedule.year")}
            value={firstYear}
            onValue={setFirstYear}
          />
          <InputField
            id="schedule-count"
            type="number"
            min={1}
            max={MAX_COUNT}
            label={t("schedule.count")}
            value={count}
            onValue={setCount}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          disabled={!canCalculate}
          onClick={() => {
            const made = yearlySchedule(Number(total), Number(firstYear), parts, plannedOn);
            setRows(
              made.map((payment, index) => ({
                key: nextKey + index,
                due_on: payment.due_on,
                amount: String(payment.amount),
              })),
            );
            setNextKey(nextKey + made.length);
          }}
        >
          {t("schedule.calculate")}
        </Button>
      </fieldset>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-fg">{t("plan.payments")}</h3>
        {rows.length === 0 ? (
          <p className="text-sm text-fg-muted">{t("plan.noPayments")}</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {rows.map((row, index) => (
              <li key={row.key} className="flex items-center gap-2">
                <Input
                  type="date"
                  className="min-w-0 flex-1"
                  aria-label={t("plan.rowDate", { number: index + 1 })}
                  aria-invalid={(checked && !goodRow(row)) || undefined}
                  value={row.due_on}
                  onChange={(event) => {
                    change(row.key, { due_on: event.target.value });
                  }}
                />
                <Input
                  type="number"
                  min={1}
                  step={1}
                  className="min-w-0 flex-1 text-right tabular-nums"
                  aria-label={t("plan.rowAmount", { number: index + 1 })}
                  aria-invalid={(checked && !goodRow(row)) || undefined}
                  value={row.amount}
                  onChange={(event) => {
                    change(row.key, { amount: event.target.value });
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t("plan.removeRow", { number: index + 1 })}
                  onClick={() => {
                    setRows(rows.filter((item) => item.key !== row.key));
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ol>
        )}
        {rows.length > 0 ? (
          <p className="text-sm text-fg-muted tabular-nums">
            {t("plan.sum", { value: money.format(sum) })}
          </p>
        ) : null}
        {checked && !rows.every(goodRow) ? (
          <p role="alert" className="text-sm text-fg-danger">
            {t("plan.rowsError")}
          </p>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={() => {
            setRows([...rows, { key: nextKey, due_on: "", amount: "" }]);
            setNextKey(nextKey + 1);
          }}
        >
          <Plus aria-hidden="true" />
          {t("plan.addRow")}
        </Button>
      </div>
      <TextareaField
        id="exit-plan-note"
        label={t("plan.note")}
        value={note}
        onValue={setNote}
        maxLength={2000}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("plan.save")}
      </Button>
    </form>
  );
}
