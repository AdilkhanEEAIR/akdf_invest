"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  advanceStage,
  applicationKeys,
  returnStage,
  useStages,
  type Application,
} from "@/entities/application";
import { isApiError } from "@/shared/api";
import {
  Button,
  ConfirmButton,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export const MIN_RETURN_NOTE_LENGTH = 10;

export function StageActions({ application }: { application: Application }) {
  const t = useTranslations("features.stage-advance");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const stages = useStages(application.id);
  const [note, setNote] = useState("");

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: applicationKeys.detail(application.id) });
    void queryClient.invalidateQueries({ queryKey: applicationKeys.stages(application.id) });
  };
  const done = (updated: Application, title: string) => {
    toast.show({ title, tone: "success" });
    queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
    void queryClient.invalidateQueries({ queryKey: applicationKeys.stages(updated.id) });
    void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
  };

  const route = stages.data?.route ?? [];
  const currentCode = stages.data?.current?.code ?? null;
  const index = route.findIndex((stage) => stage.code === currentCode);
  const current = index >= 0 ? route[index] : undefined;
  const next = index >= 0 ? route[index + 1] : undefined;
  const previous = index > 0 ? route[index - 1] : undefined;

  const advancing = useMutation({
    mutationFn: () => advanceStage(application.id, application.version, null),
    onSuccess: (updated) => {
      done(updated, t("advanced", { stage: next?.name ?? "" }));
    },
  });
  const returning = useMutation({
    mutationFn: () => returnStage(application.id, application.version, note.trim()),
    onSuccess: (updated) => {
      done(updated, t("returned", { stage: previous?.name ?? "" }));
      setNote("");
    },
  });

  if (application.status !== "in_review" || current?.status !== "in_review") {
    return null;
  }
  const error = advancing.error ?? returning.error;
  const conflict = isApiError(error) && error.code === "application.version_conflict";
  const canAdvance = next?.status === "in_review";
  const noteReady = note.trim().length >= MIN_RETURN_NOTE_LENGTH;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {canAdvance ? (
          <ConfirmButton
            pending={advancing.isPending}
            title={t("advanceTitle", { stage: next.name })}
            description={t("advanceDescription", {
              current: current.name,
              days: next.working_days,
            })}
            confirmLabel={t("advanceConfirm")}
            onConfirm={() => {
              advancing.mutate();
            }}
          >
            {t("advance")}
          </ConfirmButton>
        ) : (
          <p className="self-center text-sm text-fg-muted">{t("lastStage")}</p>
        )}
        {previous ? (
          <ConfirmButton
            variant="outline"
            pending={returning.isPending}
            title={t("returnTitle", { stage: previous.name })}
            description={t("returnDescription")}
            confirmLabel={t("returnConfirm")}
            confirmDisabled={!noteReady}
            onConfirm={() => {
              returning.mutate();
            }}
            details={
              <FormField
                id="stage-return-note"
                label={t("note")}
                hint={t("noteHint", { min: MIN_RETURN_NOTE_LENGTH })}
              >
                <Textarea
                  id="stage-return-note"
                  rows={3}
                  maxLength={2000}
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                  }}
                />
              </FormField>
            }
          >
            {t("return")}
          </ConfirmButton>
        ) : null}
      </div>
      {error ? (
        <div className="flex flex-wrap items-center gap-3">
          <FormError message={conflict ? t("conflict") : errorMessage(error)} />
          {conflict ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                advancing.reset();
                returning.reset();
                refresh();
              }}
            >
              {t("reload")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
