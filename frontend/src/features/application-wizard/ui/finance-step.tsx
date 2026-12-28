"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { exitStrategies, financingTypes, type Application } from "@/entities/application";
import { numberParameter, useFundConditions } from "@/entities/fund-profile";
import { isApiError } from "@/shared/api";
import { numberFormat } from "@/shared/lib";
import {
  Button,
  fieldA11yProps,
  Form,
  FormField,
  Input,
  NativeSelect,
  Textarea,
} from "@/shared/ui";
import {
  createFinanceSchema,
  financeAutosaveChanges,
  toFinanceChanges,
  toFinanceDefaults,
  type FinanceValues,
} from "../model/finance-schema";
import { ruleHints } from "../model/rule-hints";
import type { WizardSaver } from "../model/use-application-save";
import { useAutosave } from "../model/use-autosave";
import { FitPanel } from "./fit-panel";
import { StepActions, primaryActionClass } from "./step-actions";
import { StepShell } from "./step-shell";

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
  onBack?: (() => void) | undefined;
}

export function FinanceStep({ application, saver, onBack }: FinanceStepProps) {
  const t = useTranslations("features.application-wizard.finance");
  const tFit = useTranslations("features.application-wizard.fit");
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

  const legend = "mb-3 font-semibold text-fg";
  const columns = "grid gap-4 @min-[40rem]:grid-cols-2 @min-[80rem]:grid-cols-1";

  return (
    <StepShell step="finance" aside={<FitPanel hints={hints} />}>
      <Form
        own
        className="flex flex-col gap-8"
        onSubmit={(event) => {
          void form.handleSubmit(submit)(event);
        }}
      >
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className={legend}>{t("groups.money")}</legend>
          <FormField id="financing_type" label={t("fields.financing_type")}>
            <NativeSelect id="financing_type" {...form.register("financing_type")}>
              {financingTypes.map((type) => (
                <option key={type} value={type}>
                  {t(`financingTypes.${type}`)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <div className={columns}>{moneyFields.map(numberInput)}</div>
        </fieldset>
        <fieldset className="min-w-0">
          <legend className={legend}>{t("groups.indicators")}</legend>
          <div className={columns}>{indicatorFields.map(numberInput)}</div>
        </fieldset>
        <fieldset className="flex min-w-0 flex-col gap-4">
          <legend className={legend}>{t("groups.exit")}</legend>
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
        </fieldset>
        <StepActions
          onBack={onBack}
          disabled={saver.isPending}
          summary={
            hints.length > 0
              ? tFit("summary", {
                  passed: hints.filter((hint) => hint.passed).length,
                  total: hints.length,
                })
              : undefined
          }
        >
          <Button type="submit" className={primaryActionClass} disabled={saver.isPending}>
            {saver.isPending ? t("saving") : t("next")}
          </Button>
        </StepActions>
      </Form>
    </StepShell>
  );
}
