"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applicationKeys, type Application } from "@/entities/application";
import { decisionKeys, makeDecision } from "@/entities/decision";
import { useFundConditions } from "@/entities/fund-profile";
import { cn } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  FormField,
  Input,
  Textarea,
  fieldA11yProps,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import {
  createDecisionSchema,
  sharePercent,
  toDecisionPayload,
  type DecisionValues,
} from "../model/decision-schema";

export function DecisionForm({ application }: { application: Application }) {
  const t = useTranslations("features.decision-make");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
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
      toast.show({ title: tToast("decisionSaved"), tone: "success" });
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
  const [pending, setPending] = useState<DecisionValues | null>(null);

  return (
    <form
      noValidate
      className="flex flex-col gap-5 rounded-2xl border-2 border-line-card bg-surface p-6 shadow-md"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          setPending(values);
        })(event);
      }}
    >
      <h2 className="text-xl font-semibold tracking-tight text-fg">{t("title")}</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-fg">{t("outcome")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["approved", "rejected"] as const).map((value) => (
            <label
              key={value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 px-3 text-sm font-semibold transition-colors duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-line-brand",
                outcome === value
                  ? value === "approved"
                    ? "border-data-success bg-success-soft text-fg-success"
                    : "border-fg-danger bg-danger-soft text-fg-danger"
                  : "border-line-field bg-surface text-fg hover:border-line-brand-soft",
              )}
            >
              <input type="radio" value={value} className="sr-only" {...form.register("outcome")} />
              {value === "approved" ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <X aria-hidden="true" className="size-4" />
              )}
              {t(`outcomes.${value}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {outcome === "approved" ? (
        <div className="grid gap-3">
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
          <div className="flex items-baseline justify-between gap-2 rounded-lg bg-sunken px-3 py-2 text-sm">
            <span className="text-fg-muted">{t("share")}</span>
            <span className="font-semibold text-fg tabular-nums">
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
      <p className="text-xs text-fg-muted">{t("final")}</p>
      <FormError message={decision.error ? errorMessage(decision.error) : undefined} />
      <Button type="submit" size="lg" loading={decision.isPending}>
        {t("submit")}
      </Button>
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
          }
        }}
        title={t("confirm.title", {
          outcome: t(`outcomes.${pending?.outcome ?? outcome}`),
          number: application.number ?? "—",
        })}
        description={t("final")}
        confirmLabel={t("confirm.action")}
        cancelLabel={t("confirm.cancel")}
        tone={pending?.outcome === "rejected" ? "danger" : "default"}
        pending={decision.isPending}
        onConfirm={() => {
          if (pending) {
            decision.mutate(pending, {
              onSettled: () => {
                setPending(null);
              },
            });
          }
        }}
      />
    </form>
  );
}
