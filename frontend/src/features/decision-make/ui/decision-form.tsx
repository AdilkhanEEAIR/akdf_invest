"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applicationKeys, type Application } from "@/entities/application";
import { decisionKeys, makeDecision } from "@/entities/decision";
import { useFundConditions } from "@/entities/fund-profile";
import {
  Button,
  FormError,
  FormField,
  Input,
  Textarea,
  fieldA11yProps,
  useErrorMessage,
} from "@/shared/ui";
import {
  createDecisionSchema,
  sharePercent,
  toDecisionPayload,
  type DecisionValues,
} from "../model/decision-schema";

export function DecisionForm({ application }: { application: Application }) {
  const t = useTranslations("features.decision-make");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const conditions = useFundConditions(locale);
  const limit = conditions.data?.parameters.max_fund_share_percent;
  const maxShare = typeof limit === "number" ? limit : null;
  const total = application.total_project_cost;
  const schema = useMemo(
    () => createDecisionSchema((key) => t(`validation.${key}`), { total, maxShare }),
    [t, total, maxShare],
  );
  const form = useForm<DecisionValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      outcome: "approved",
      rationale: "",
      approved_amount: application.requested_amount ?? 0,
      conditions: "",
    },
  });
  const [outcome, amount] = useWatch({
    control: form.control,
    name: ["outcome", "approved_amount"],
  });
  const share = sharePercent(amount, total);
  const decision = useMutation({
    mutationFn: (values: DecisionValues) =>
      makeDecision(application.id, toDecisionPayload(values, total)),
    onSuccess: (saved) => {
      queryClient.setQueryData(decisionKeys.detail(application.id), saved);
      for (const queryKey of [
        applicationKeys.detail(application.id),
        applicationKeys.history(application.id),
        applicationKeys.lists(),
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-lg border p-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          decision.mutate(values);
        })(event);
      }}
    >
      <h2 className="text-lg font-semibold">{t("title")}</h2>
      <fieldset className="flex gap-4 text-sm">
        <legend className="mb-2 font-medium">{t("outcome")}</legend>
        {(["approved", "rejected"] as const).map((value) => (
          <label key={value} className="flex items-center gap-2">
            <input type="radio" value={value} {...form.register("outcome")} />
            {t(`outcomes.${value}`)}
          </label>
        ))}
      </fieldset>
      {outcome === "approved" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField
            id="approved_amount"
            label={t("amount")}
            error={errors.approved_amount?.message}
          >
            <Input
              type="number"
              min={1}
              {...fieldA11yProps("approved_amount", errors.approved_amount?.message)}
              {...form.register("approved_amount", { valueAsNumber: true })}
            />
          </FormField>
          <div className="flex flex-col gap-2 text-sm">
            <span className="font-medium">{t("share")}</span>
            <span>
              {share === null ? "—" : `${String(share)}%`}
              {maxShare === null ? "" : ` ${t("limit", { limit: maxShare })}`}
            </span>
          </div>
        </div>
      ) : null}
      <FormField id="rationale" label={t("rationale")} error={errors.rationale?.message}>
        <Textarea
          rows={4}
          {...fieldA11yProps("rationale", errors.rationale?.message)}
          {...form.register("rationale")}
        />
      </FormField>
      <FormField id="decision-conditions" label={t("conditions")}>
        <Textarea id="decision-conditions" rows={2} {...form.register("conditions")} />
      </FormField>
      <p className="text-xs text-muted-foreground">{t("final")}</p>
      <FormError message={decision.error ? errorMessage(decision.error) : undefined} />
      <Button type="submit" className="self-start" disabled={decision.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
