"use client";

import { ArrowRight } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { numberParameter, useFundConditions } from "@/entities/fund-profile";
import { precheckRequest, type EvaluationResult } from "@/entities/rule-evaluation";
import { activeOptions, useSectors } from "@/entities/reference";
import { isApiError } from "@/shared/api";
import { countryName, numberFormat } from "@/shared/lib";
import {
  Button,
  fieldA11yProps,
  Form,
  FormError,
  FormField,
  Input,
  NativeSelect,
  useErrorMessage,
} from "@/shared/ui";

import {
  countryCodes,
  createPrecheckSchema,
  financingTypes,
  type PrecheckValues,
} from "../model/precheck-schema";

type FieldName = FieldPath<PrecheckValues>;

const numberFields = [
  { name: "total_project_cost", label: "totalProjectCost", min: 1000 },
  { name: "own_contribution", label: "ownContribution", min: 0 },
  { name: "requested_amount", label: "requestedAmount", min: 1 },
  { name: "investment_term_months", label: "investmentTermMonths", min: 1 },
] as const;

const fieldNames: readonly string[] = [
  "country_code",
  "sector_id",
  "financing_type",
  ...numberFields.map((field) => field.name),
  "has_prohibited_activity",
];

function isFieldName(name: string): name is FieldName {
  return fieldNames.includes(name);
}

interface PrecheckFormProps {
  onResult: (result: EvaluationResult) => void;
}

export function PrecheckForm({ onResult }: PrecheckFormProps) {
  const t = useTranslations("features.precheck-form");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const sectors = useSectors();
  const conditions = useFundConditions(locale);

  const schema = useMemo(() => createPrecheckSchema((key) => t(`validation.${key}`)), [t]);
  const form = useForm<PrecheckValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      country_code: "KG",
      sector_id: "",
      financing_type: "equity",
      has_prohibited_activity: false,
    },
  });

  const precheck = useMutation({
    mutationFn: (values: PrecheckValues) => precheckRequest(values, locale),
    onSuccess: onResult,
    onError: (error) => {
      const details = isApiError(error) ? error.details : [];
      for (const detail of details) {
        if (isFieldName(detail.field)) {
          form.setError(detail.field, { message: t("validation.unknown") });
        }
      }
    },
  });

  const errorOf = (name: FieldName) => form.getFieldState(name, form.formState).error?.message;
  const [own, total] = useWatch({
    control: form.control,
    name: ["own_contribution", "total_project_cost"],
  });
  const number = numberFormat(locale, { maximumFractionDigits: 2 });
  const parameters = conditions.data?.parameters;
  const minAmount = numberParameter(parameters, "min_investment_amount");
  const maxAmount = numberParameter(parameters, "max_investment_amount");
  const minOwn = numberParameter(parameters, "min_own_contribution_percent");
  const ownShare = own >= 0 && total > 0 ? (own / total) * 100 : null;
  const hints: Partial<Record<FieldName, string>> = {
    ...(minAmount !== null && maxAmount !== null
      ? {
          requested_amount: t("hints.requestedAmount", {
            min: number.format(minAmount),
            max: number.format(maxAmount),
          }),
        }
      : {}),
    ...(minOwn !== null
      ? {
          own_contribution:
            ownShare === null
              ? t("hints.ownContribution", { limit: number.format(minOwn) })
              : t(own * 100 >= total * minOwn ? "hints.ownSharePassed" : "hints.ownShare", {
                  share: number.format(Math.floor(ownShare * 100) / 100),
                  limit: number.format(minOwn),
                }),
        }
      : {}),
  };
  const activeSectors = activeOptions(sectors.data ?? [], locale);

  return (
    <Form
      own
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          precheck.mutate(values);
        })(event);
      }}
    >
      <FormError message={precheck.error ? errorMessage(precheck.error) : undefined} />
      <div className="grid gap-4 @min-[40rem]:grid-cols-2">
        <FormField id="country_code" label={t("country")}>
          <NativeSelect id="country_code" {...form.register("country_code")}>
            {countryCodes.map((code) => (
              <option key={code} value={code}>
                {countryName(code, locale)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="sector_id" label={t("sector")} error={errorOf("sector_id")}>
          <NativeSelect
            {...fieldA11yProps("sector_id", errorOf("sector_id"))}
            disabled={sectors.isPending}
            {...form.register("sector_id")}
          >
            <option value="">{t("chooseSector")}</option>
            {activeSectors.map((sector) => (
              <option key={sector.id} value={sector.id}>
                {sector.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="financing_type" label={t("financingType")}>
          <NativeSelect id="financing_type" {...form.register("financing_type")}>
            {financingTypes.map((type) => (
              <option key={type} value={type}>
                {t(`financingTypes.${type}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {numberFields.map((field) => (
          <FormField
            key={field.name}
            id={field.name}
            label={t(field.label)}
            error={errorOf(field.name)}
            hint={hints[field.name]}
          >
            <Input
              type="number"
              inputMode="numeric"
              min={field.min}
              {...fieldA11yProps(field.name, errorOf(field.name), field.name in hints)}
              {...form.register(field.name, { valueAsNumber: true })}
            />
          </FormField>
        ))}
      </div>
      <div className="flex items-start gap-3 rounded-lg bg-sunken p-4">
        <input
          id="has_prohibited_activity"
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 accent-(--bg-accent)"
          {...form.register("has_prohibited_activity")}
        />
        <label htmlFor="has_prohibited_activity" className="text-sm text-fg">
          {t("prohibitedActivity")}
        </label>
      </div>
      <Button type="submit" className="self-start" loading={precheck.isPending}>
        {t("submit")}
        <ArrowRight aria-hidden="true" />
      </Button>
    </Form>
  );
}
