"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applicationKeys, type Application } from "@/entities/application";
import {
  conclusionKeys,
  ConclusionView,
  recommendations,
  saveConclusion,
  useConclusion,
  type Conclusion,
} from "@/entities/conclusion";
import { useFundConditions } from "@/entities/fund-profile";
import { useVoting } from "@/entities/voting";
import {
  Button,
  FormError,
  FormField,
  Input,
  LoadingState,
  NativeSelect,
  Textarea,
  fieldA11yProps,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import {
  createConclusionSchema,
  proposedShare,
  toConclusionPayload,
  type ConclusionValues,
  type ProposalLimits,
} from "../model/conclusion-schema";

const EDITABLE = new Set(["in_review", "info_requested"]);
const textFields = ["summary", "strengths", "risks", "conditions"] as const;

export function ConclusionEditor({ application }: { application: Application }) {
  const locale = useLocale();
  const conclusion = useConclusion(application.id);
  const voting = useVoting(application.id);
  const conditions = useFundConditions(locale);
  const limit = conditions.data?.parameters.max_fund_share_percent;
  const limits = useMemo<ProposalLimits>(
    () => ({
      enabled: voting.data?.enabled ?? false,
      total: application.total_project_cost,
      maxShare: typeof limit === "number" ? limit : null,
    }),
    [voting.data?.enabled, application.total_project_cost, limit],
  );

  if (conclusion.isPending) {
    return <LoadingState rows={3} />;
  }
  if (!EDITABLE.has(application.status)) {
    return conclusion.data ? <ConclusionView conclusion={conclusion.data} /> : null;
  }
  if (voting.isPending) {
    return <LoadingState rows={3} />;
  }
  return (
    <ConclusionForm
      application={application}
      conclusion={conclusion.data ?? null}
      limits={limits}
    />
  );
}

function ConclusionForm({
  application,
  conclusion,
  limits,
}: {
  application: Application;
  conclusion: Conclusion | null;
  limits: ProposalLimits;
}) {
  const applicationId = application.id;
  const t = useTranslations("features.conclusion-edit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const tView = useTranslations("entities.conclusion");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const schema = useMemo(
    () => createConclusionSchema((key) => t(`validation.${key}`), limits),
    [t, limits],
  );
  const form = useForm<ConclusionValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      recommendation: conclusion?.recommendation ?? "approve",
      summary: conclusion?.summary ?? "",
      strengths: conclusion?.strengths ?? "",
      risks: conclusion?.risks ?? "",
      conditions: conclusion?.conditions ?? "",
      proposed_amount: conclusion?.proposed_amount ?? application.requested_amount ?? 0,
      proposed_rationale: conclusion?.proposed_rationale ?? "",
    },
  });
  const save = useMutation({
    mutationFn: (values: ConclusionValues) =>
      saveConclusion(applicationId, toConclusionPayload(values, limits)),
    onSuccess: (saved) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      queryClient.setQueryData(conclusionKeys.detail(applicationId), saved);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.tasks() });
    },
  });
  const amount = useWatch({ control: form.control, name: "proposed_amount" });
  const share = proposedShare(amount, limits.total);
  const errorOf = (name: keyof ConclusionValues) => form.formState.errors[name]?.message;

  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <h2 className="text-lg font-semibold text-fg">{t("title")}</h2>
      <FormField id="recommendation" label={tView("recommendation")}>
        <NativeSelect id="recommendation" {...form.register("recommendation")}>
          {recommendations.map((value) => (
            <option key={value} value={value}>
              {tView(`recommendations.${value}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {textFields.map((name) => (
        <FormField key={name} id={name} label={tView(name)} error={errorOf(name)}>
          <Textarea
            rows={name === "summary" ? 4 : 2}
            className="[field-sizing:content]"
            {...fieldA11yProps(name, errorOf(name))}
            {...form.register(name)}
          />
        </FormField>
      ))}
      {limits.enabled ? (
        <fieldset className="flex flex-col gap-3 rounded-xl bg-sunken p-4">
          <legend className="float-left w-full font-semibold text-fg">{t("proposal.title")}</legend>
          <p className="text-sm text-fg-muted">{t("proposal.lead")}</p>
          <FormField
            id="proposed_amount"
            label={t("proposal.amount")}
            error={errorOf("proposed_amount")}
          >
            <Input
              type="number"
              min={1}
              {...fieldA11yProps("proposed_amount", errorOf("proposed_amount"))}
              {...form.register("proposed_amount", { valueAsNumber: true })}
            />
          </FormField>
          <p className="text-sm text-fg">
            {t("proposal.share", { share: share === null ? "—" : String(share) })}
            {limits.maxShare === null ? "" : ` ${t("proposal.limit", { limit: limits.maxShare })}`}
          </p>
          <FormField
            id="proposed_rationale"
            label={t("proposal.rationale")}
            error={errorOf("proposed_rationale")}
          >
            <Textarea
              rows={3}
              {...fieldA11yProps("proposed_rationale", errorOf("proposed_rationale"))}
              {...form.register("proposed_rationale")}
            />
          </FormField>
        </fieldset>
      ) : null}
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" disabled={save.isPending}>
          {t("save")}
        </Button>
        {save.isSuccess ? (
          <p role="status" className="text-sm text-fg-muted">
            {t("saved")}
          </p>
        ) : null}
      </div>
    </form>
  );
}
