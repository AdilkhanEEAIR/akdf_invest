"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { applicationKeys } from "@/entities/application";
import { rerunEvaluation, ruleEvaluationKeys } from "@/entities/rule-evaluation";
import { ConfirmButton, FormError, useErrorMessage } from "@/shared/ui";

export function RerunRulesButton({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.rule-evaluation-rerun");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const rerun = useMutation({
    mutationFn: () => rerunEvaluation(applicationId, locale),
    onSuccess: (evaluation) => {
      queryClient.setQueryData(ruleEvaluationKeys.latest(applicationId, locale), evaluation);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
    },
  });

  return (
    <div className="flex flex-col gap-1">
      <ConfirmButton
        variant="outline"
        pending={rerun.isPending}
        title={t("confirm.title")}
        description={t("confirm.description")}
        confirmLabel={t("confirm.action")}
        onConfirm={() => {
          rerun.mutate();
        }}
      >
        {rerun.isPending ? t("running") : t("rerun")}
      </ConfirmButton>
      <FormError message={rerun.error ? errorMessage(rerun.error) : undefined} />
    </div>
  );
}
