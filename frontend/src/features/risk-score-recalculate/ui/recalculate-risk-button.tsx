"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { isFinished, useJob } from "@/entities/job";
import { recalculateRisk, riskScoreKeys } from "@/entities/risk-score";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

export function RecalculateRiskButton({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.risk-score-recalculate");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [jobId, setJobId] = useState<string | null>(null);
  const job = useJob(jobId);
  const start = useMutation({
    mutationFn: () => recalculateRisk(applicationId),
    onSuccess: (id) => {
      setJobId(id);
    },
  });
  const finished = isFinished(job.data);

  useEffect(() => {
    if (finished) {
      void queryClient.invalidateQueries({ queryKey: riskScoreKeys.latest(applicationId) });
    }
  }, [finished, applicationId, queryClient]);

  const running = start.isPending || (jobId !== null && !finished);
  const failed = job.data?.status === "failed";

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="outline"
        disabled={running}
        onClick={() => {
          start.mutate();
        }}
      >
        {running ? t("running") : t("recalculate")}
      </Button>
      <FormError
        message={start.error ? errorMessage(start.error) : failed ? t("failed") : undefined}
      />
    </div>
  );
}
