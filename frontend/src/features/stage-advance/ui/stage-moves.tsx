"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  advanceStage,
  applicationKeys,
  returnStage,
  type Application,
} from "@/entities/application";
import { isApiError } from "@/shared/api";
import {
  Button,
  ConfirmButton,
  ConfirmDialog,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { useStagePosition } from "../model/use-stage-position";

export const MIN_RETURN_NOTE_LENGTH = 10;

function useStageDone() {
  const toast = useToast();
  const queryClient = useQueryClient();
  return (updated: Application, title: string) => {
    toast.show({ title, tone: "success" });
    queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
    void queryClient.invalidateQueries({ queryKey: applicationKeys.stages(updated.id) });
    void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
  };
}

interface StageErrorProps {
  application: Application;
  error: unknown;
  onReset: () => void;
}

function StageError({ application, error, onReset }: StageErrorProps) {
  const t = useTranslations("features.stage-advance");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const conflict = isApiError(error) && error.code === "application.version_conflict";

  if (!error) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <FormError message={conflict ? t("conflict") : errorMessage(error)} />
      {conflict ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onReset();
            void queryClient.invalidateQueries({
              queryKey: applicationKeys.detail(application.id),
            });
            void queryClient.invalidateQueries({
              queryKey: applicationKeys.stages(application.id),
            });
          }}
        >
          {t("reload")}
        </Button>
      ) : null}
    </div>
  );
}

export function AdvanceStageButton({ application }: { application: Application }) {
  const t = useTranslations("features.stage-advance");
  const done = useStageDone();
  const { current, next, canAdvance } = useStagePosition(application);
  const advancing = useMutation({
    mutationFn: () => advanceStage(application.id, application.version, null),
    onSuccess: (updated) => {
      done(updated, t("advanced", { stage: next?.name ?? "" }));
    },
  });

  if (!canAdvance || !current || !next) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      <ConfirmButton
        pending={advancing.isPending}
        title={t("advanceTitle", { stage: next.name })}
        description={t("advanceDescription", { current: current.name, days: next.working_days })}
        confirmLabel={t("advanceConfirm")}
        onConfirm={() => {
          advancing.mutate();
        }}
      >
        {t("advance")}
      </ConfirmButton>
      <StageError
        application={application}
        error={advancing.error}
        onReset={() => {
          advancing.reset();
        }}
      />
    </div>
  );
}

interface ReturnStageDialogProps {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReturnStageDialog({ application, open, onOpenChange }: ReturnStageDialogProps) {
  const t = useTranslations("features.stage-advance");
  const done = useStageDone();
  const { previous } = useStagePosition(application);
  const [note, setNote] = useState("");
  const returning = useMutation({
    mutationFn: () => returnStage(application.id, application.version, note.trim()),
    onSuccess: (updated) => {
      done(updated, t("returned", { stage: previous?.name ?? "" }));
      setNote("");
      onOpenChange(false);
    },
  });

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("returnTitle", { stage: previous?.name ?? "" })}
      description={t("returnDescription")}
      confirmLabel={t("returnConfirm")}
      cancelLabel={t("cancel")}
      pending={returning.isPending}
      confirmDisabled={note.trim().length < MIN_RETURN_NOTE_LENGTH}
      onConfirm={() => {
        returning.mutate();
      }}
    >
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
      <StageError
        application={application}
        error={returning.error}
        onReset={() => {
          returning.reset();
        }}
      />
    </ConfirmDialog>
  );
}
