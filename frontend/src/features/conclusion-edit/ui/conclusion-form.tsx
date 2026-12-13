"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import type { Application } from "@/entities/application";
import {
  conclusionKeys,
  ConclusionView,
  recommendations,
  saveConclusion,
  useConclusion,
  type Conclusion,
} from "@/entities/conclusion";
import {
  Button,
  FormError,
  FormField,
  LoadingState,
  NativeSelect,
  Textarea,
  fieldA11yProps,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import {
  createConclusionSchema,
  toConclusionPayload,
  type ConclusionValues,
} from "../model/conclusion-schema";

const EDITABLE = new Set(["in_review", "info_requested"]);
const textFields = ["summary", "strengths", "risks", "conditions"] as const;

export function ConclusionEditor({ application }: { application: Application }) {
  const conclusion = useConclusion(application.id);

  if (conclusion.isPending) {
    return <LoadingState rows={3} />;
  }
  if (!EDITABLE.has(application.status)) {
    return conclusion.data ? <ConclusionView conclusion={conclusion.data} /> : null;
  }
  return <ConclusionForm applicationId={application.id} conclusion={conclusion.data ?? null} />;
}

function ConclusionForm({
  applicationId,
  conclusion,
}: {
  applicationId: string;
  conclusion: Conclusion | null;
}) {
  const t = useTranslations("features.conclusion-edit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const tView = useTranslations("entities.conclusion");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const schema = useMemo(() => createConclusionSchema((key) => t(`validation.${key}`)), [t]);
  const form = useForm<ConclusionValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      recommendation: conclusion?.recommendation ?? "approve",
      summary: conclusion?.summary ?? "",
      strengths: conclusion?.strengths ?? "",
      risks: conclusion?.risks ?? "",
      conditions: conclusion?.conditions ?? "",
    },
  });
  const save = useMutation({
    mutationFn: (values: ConclusionValues) =>
      saveConclusion(applicationId, toConclusionPayload(values)),
    onSuccess: (saved) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      queryClient.setQueryData(conclusionKeys.detail(applicationId), saved);
    },
  });
  const errorOf = (name: keyof ConclusionValues) => form.formState.errors[name]?.message;

  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-lg border p-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <h2 className="font-semibold">{t("title")}</h2>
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
            rows={name === "summary" ? 5 : 3}
            {...fieldA11yProps(name, errorOf(name))}
            {...form.register(name)}
          />
        </FormField>
      ))}
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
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
