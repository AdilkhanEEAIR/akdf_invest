"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { exitStrategies, financingTypes, type Application } from "@/entities/application";
import { numberParameter, useFundConditions } from "@/entities/fund-profile";
import { isApiError } from "@/shared/api";
import { cn, numberFormat } from "@/shared/lib";
import { Button, FormField, Input, NativeSelect, Textarea, fieldA11yProps } from "@/shared/ui";
import {
  createFinanceSchema,
  financeAutosaveChanges,
  sharePercent,
  toFinanceChanges,
  toFinanceDefaults,
  type FinanceValues,
} from "../model/finance-schema";
import { ruleHints, type RuleHint } from "../model/rule-hints";
import type { WizardSaver } from "../model/use-application-save";
import { useAutosave } from "../model/use-autosave";

type FieldName = FieldPath<FinanceValues>;

const moneyFields = [
  "total_project_cost",
  "requested_amount",
  "own_contribution",
  "other_financing",
] as const;
const indicatorFields = [
  "investment_term_months",
  "current_annual_revenue",
  "projected_annual_revenue",
  "projected_annual_net_profit",
  "payback_months",
] as const;

const fieldNames: readonly string[] = [
  ...moneyFields,
  ...indicatorFields,
  "financing_type",
  "exit_strategy",
  "exit_strategy_note",
];

function isFieldName(name: string): name is FieldName {
  return fieldNames.includes(name);
}

interface FinanceStepProps {
  application: Application;
  saver: WizardSaver;
}

export function FinanceStep({ application, saver }: FinanceStepProps) {
  const t = useTranslations("features.application-wizard.finance");
  const locale = useLocale();
  const conditions = useFundConditions(locale);
  const schema = useMemo(() => createFinanceSchema((key) => t(`validation.${key}`)), [t]);
  const form = useForm<FinanceValues>({
    resolver: zodResolver(schema),
    defaultValues: toFinanceDefaults(application),
  });
  useAutosave({
    form,
    saver,
    collect: (values) => financeAutosaveChanges(values, application, schema),
  });
  const errorOf = (name: FieldName) => form.getFieldState(name, form.formState).error?.message;
  const [financingType, requested, own, total, term, exitStrategy] = useWatch({
    control: form.control,
    name: [
      "financing_type",
      "requested_amount",
      "own_contribution",
      "total_project_cost",
      "investment_term_months",
      "exit_strategy",
    ],
  });
  const share = sharePercent(requested, total);
  const ownShare = sharePercent(own, total);
  const hints = conditions.data
    ? ruleHints(
        {
          financing_type: financingType,
          requested_amount: requested,
          own_contribution: own,
          total_project_cost: total,
          investment_term_months: term,
        },
        conditions.data.parameters,
      )
    : [];
  const percent = numberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const whole = numberFormat(locale, { maximumFractionDigits: 2 });
  const parameters = conditions.data?.parameters;
  const minAmount = numberParameter(parameters, "min_investment_amount");
  const maxAmount = numberParameter(parameters, "max_investment_amount");
  const minOwn = numberParameter(parameters, "min_own_contribution_percent");
  const fieldHints: Partial<Record<FieldName, string>> = {
    ...(minAmount !== null && maxAmount !== null
      ? {
          requested_amount: t("limits.requested_amount", {
            min: whole.format(minAmount),
            max: whole.format(maxAmount),
          }),
        }
      : {}),
    ...(minOwn !== null
      ? { own_contribution: t("limits.own_contribution", { value: whole.format(minOwn) }) }
      : {}),
  };

  const submit = (values: FinanceValues) => {
    saver
      .save({ ...toFinanceChanges(values), current_step: "documents" })
      .catch((error: unknown) => {
        for (const detail of isApiError(error) ? error.details : []) {
          if (isFieldName(detail.field)) {
            form.setError(detail.field, { message: t("validation.server") });
          }
        }
      });
  };

  const numberInput = (name: (typeof moneyFields)[number] | (typeof indicatorFields)[number]) => (
    <FormField
      key={name}
      id={name}
      label={t(`fields.${name}`)}
      error={errorOf(name)}
      hint={fieldHints[name]}
    >
      <Input
        type="number"
        inputMode="numeric"
        {...fieldA11yProps(name, errorOf(name), name in fieldHints)}
        {...form.register(name, { valueAsNumber: true })}
      />
    </FormField>
  );

  const hintText = (hint: RuleHint) => {
    if (hint.code === "R-002") {
      return t(hint.passed ? "hints.R-002.pass" : "hints.R-002.fail");
    }
    const isShare = hint.code === "R-003" || hint.code === "R-009";
    const values = {
      actual: (isShare ? percent : whole).format(Number(hint.actual)),
      limit: whole.format(Number(hint.limit)),
    };
    return t(hint.passed ? `hints.${hint.code}.pass` : `hints.${hint.code}.fail`, values);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        void form.handleSubmit(submit)(event);
      }}
    >
      <FormField id="financing_type" label={t("fields.financing_type")}>
        <NativeSelect id="financing_type" {...form.register("financing_type")}>
          {financingTypes.map((type) => (
            <option key={type} value={type}>
              {t(`financingTypes.${type}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <div className="grid gap-4 @min-[40rem]:grid-cols-2">{moneyFields.map(numberInput)}</div>
      <p className="text-sm">
        {t("share")}:{" "}
        <span className="font-semibold">{share === null ? "—" : `${percent.format(share)}%`}</span>
        <span aria-hidden="true" className="mx-2 text-fg-muted">
          ·
        </span>
        {t("ownShare")}:{" "}
        <span className="font-semibold">
          {ownShare === null ? "—" : `${percent.format(ownShare)}%`}
        </span>
      </p>
      {hints.length > 0 ? (
        <ul aria-label={t("hintsTitle")} className="flex flex-col gap-2">
          {hints.map((hint) => (
            <li
              key={hint.code}
              className={cn(
                "rounded-md border px-3 py-2 text-sm",
                hint.passed
                  ? "border-data-success/40 bg-success-soft text-fg-success"
                  : "border-highlight/60 bg-warning-soft text-fg-warning",
              )}
            >
              <span className="font-mono text-xs">{hint.code}</span> {hintText(hint)}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-4 @min-[40rem]:grid-cols-2">{indicatorFields.map(numberInput)}</div>
      <FormField
        id="exit_strategy"
        label={t("fields.exit_strategy")}
        error={errorOf("exit_strategy")}
      >
        <NativeSelect
          {...fieldA11yProps("exit_strategy", errorOf("exit_strategy"))}
          {...form.register("exit_strategy")}
        >
          <option value="">{t("choose")}</option>
          {exitStrategies.map((strategy) => (
            <option key={strategy} value={strategy}>
              {t(`exitStrategies.${strategy}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {exitStrategy === "other" ? (
        <FormField
          id="exit_strategy_note"
          label={t("fields.exit_strategy_note")}
          error={errorOf("exit_strategy_note")}
        >
          <Textarea
            rows={3}
            {...fieldA11yProps("exit_strategy_note", errorOf("exit_strategy_note"))}
            {...form.register("exit_strategy_note")}
          />
        </FormField>
      ) : null}
      <Button type="submit" className="self-start" disabled={saver.isPending}>
        {saver.isPending ? t("saving") : t("next")}
      </Button>
    </form>
  );
}
