"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { aiAnalysisKeys, runAnalysis, type AnalysisKind } from "@/entities/ai-analysis";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

interface RunAnalysisButtonProps {
  applicationId: string;
  kinds?: AnalysisKind[];
  variant?: "default" | "outline";
}

export function RunAnalysisButton({
  applicationId,
  kinds = [],
  variant = "outline",
}: RunAnalysisButtonProps) {
  const t = useTranslations("features.ai-analysis-run");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const run = useMutation({
    mutationFn: () => runAnalysis(applicationId, kinds),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: aiAnalysisKeys.list(applicationId) });
    },
  });
  const label = kinds.length === 0 ? t("runAll") : t("retry");

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant={variant}
        disabled={run.isPending}
        onClick={() => {
          run.mutate();
        }}
      >
        {run.isPending ? t("starting") : label}
      </Button>
      <FormError message={run.error ? errorMessage(run.error) : undefined} />
    </div>
  );
}
