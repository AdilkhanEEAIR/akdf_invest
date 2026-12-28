"use client";

import { PenLine } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applicationKeys, type Application } from "@/entities/application";
import {
  conclusionKeys,
  ConclusionView,
  recommendations,
  saveConclusion,
  useConclusion,
  type Conclusion,
  type DraftContent,
} from "@/entities/conclusion";
import { useFundConditions } from "@/entities/fund-profile";
import { useVoting } from "@/entities/voting";
import {
  Button,
  ConfirmDialog,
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
  type ReadyConclusion,
} from "../model/conclusion-schema";
import { draftTexts, hasText, numbersLeft, numbersOf } from "../model/draft-text";
import { DraftPanel } from "./draft-panel";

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
  const form = useForm<ConclusionValues, unknown, ReadyConclusion>({
    resolver: zodResolver(schema),
    defaultValues: {
      recommendation: conclusion?.recommendation ?? "",
      summary: conclusion?.summary ?? "",
      strengths: conclusion?.strengths ?? "",
      risks: conclusion?.risks ?? "",
      conditions: conclusion?.conditions ?? "",
      proposed_amount: conclusion?.proposed_amount ?? application.requested_amount ?? 0,
      proposed_rationale: conclusion?.proposed_rationale ?? "",
    },
  });
  const [draft, setDraft] = useState<DraftContent | null>(null);
  const [replacing, setReplacing] = useState<DraftContent | null>(null);
  const [draftOpen, setDraftOpen] = useState(conclusion === null);
  const { setFocus } = form;
  useEffect(() => {
    if (draft) {
      setFocus("summary");
    }
  }, [draft, setFocus]);
  const insert = (content: DraftContent) => {
    const texts = draftTexts(content);
    for (const name of textFields) {
      form.setValue(name, texts[name], { shouldDirty: true });
    }
    form.clearErrors(textFields);
    setReplacing(null);
    setDraftOpen(false);
    setDraft({ ...content });
  };
  const save = useMutation({
    mutationFn: (values: ReadyConclusion) =>
      saveConclusion(applicationId, {
        ...toConclusionPayload(values, limits),
        ...(draft ? { from_draft: true } : {}),
      }),
    onSuccess: (saved) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      queryClient.setQueryData(conclusionKeys.detail(applicationId), saved);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.tasks() });
    },
  });
  const amount = useWatch({ control: form.control, name: "proposed_amount" });
  const texts = useWatch({ control: form.control });
  const hintOf = (name: (typeof textFields)[number]) => {
    const left = draft ? numbersLeft(texts[name] ?? "", numbersOf(draft, name)) : [];
    return left.length > 0 ? (
      <span className="text-sm font-medium text-fg-warning">
        {t("draft.check", { numbers: left.join(", ") })}
      </span>
    ) : undefined;
  };
  const share = proposedShare(amount, limits.total);
  const errorOf = (name: keyof ConclusionValues) => form.formState.errors[name]?.message;

  return (
    <form
      noValidate
      className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 shadow-sm @min-[40rem]:p-6"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-fg-brand"
        >
          <PenLine className="size-[18px]" />
        </span>
        <h2 className="text-lg font-semibold text-fg">{t("title")}</h2>
      </div>
      <DraftPanel
        applicationId={applicationId}
        open={draftOpen}
        inserted={draft !== null}
        onOpenChange={setDraftOpen}
        onInsert={(content) => {
          if (hasText(form.getValues())) {
            setReplacing(content);
          } else {
            insert(content);
          }
        }}
      />
      <ConfirmDialog
        open={replacing !== null}
        onOpenChange={() => {
          setReplacing(null);
        }}
        title={t("draft.replaceTitle")}
        description={t("draft.replaceText")}
        confirmLabel={t("draft.replace")}
        cancelLabel={t("draft.keep")}
        onConfirm={() => {
          if (replacing) {
            insert(replacing);
          }
        }}
      />
      <FormField
        id="recommendation"
        label={tView("recommendation")}
        hint={conclusion ? undefined : t("recommendationHint")}
        error={errorOf("recommendation")}
      >
        <NativeSelect
          {...fieldA11yProps("recommendation", errorOf("recommendation"), conclusion === null)}
          {...form.register("recommendation")}
        >
          <option value="" disabled>
            {t("choose")}
          </option>
          {recommendations.map((value) => (
            <option key={value} value={value}>
              {tView(`recommendations.${value}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {textFields.map((name) => (
        <FormField
          key={name}
          id={name}
          label={tView(name)}
          hint={hintOf(name)}
          error={errorOf(name)}
        >
          <Textarea
            rows={name === "summary" ? 4 : 2}
            className="[field-sizing:content]"
            {...fieldA11yProps(name, errorOf(name), hintOf(name) !== undefined)}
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
