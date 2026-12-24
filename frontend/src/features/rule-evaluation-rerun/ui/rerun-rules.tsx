"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { applicationKeys } from "@/entities/application";
import { rerunEvaluation, ruleEvaluationKeys } from "@/entities/rule-evaluation";
import { Button, ConfirmDialog, FormError, useErrorMessage } from "@/shared/ui";

function useRerun(applicationId: string, onDone?: () => void) {
  const locale = useLocale();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => rerunEvaluation(applicationId, locale),
    onSuccess: (evaluation) => {
      queryClient.setQueryData(ruleEvaluationKeys.latest(applicationId, locale), evaluation);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
      onDone?.();
    },
  });
}

export function RunRulesButton({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.rule-evaluation-rerun");
  const errorMessage = useErrorMessage();
  const run = useRerun(applicationId);

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        loading={run.isPending}
        onClick={() => {
          run.mutate();
        }}
      >
        {t("run")}
      </Button>
      <FormError message={run.error ? errorMessage(run.error) : undefined} />
    </div>
  );
}

interface RerunRulesDialogProps {
  applicationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RerunRulesDialog({ applicationId, open, onOpenChange }: RerunRulesDialogProps) {
  const t = useTranslations("features.rule-evaluation-rerun");
  const errorMessage = useErrorMessage();
  const rerun = useRerun(applicationId, () => {
    onOpenChange(false);
  });

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("confirm.title")}
      description={t("confirm.description")}
      confirmLabel={t("confirm.action")}
      cancelLabel={t("cancel")}
      pending={rerun.isPending}
      onConfirm={() => {
        rerun.mutate();
      }}
    >
      <FormError message={rerun.error ? errorMessage(rerun.error) : undefined} />
    </ConfirmDialog>
  );
}
