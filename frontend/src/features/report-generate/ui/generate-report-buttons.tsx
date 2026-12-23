"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { analystReportKinds, reportKeys, requestReport, type ReportKind } from "@/entities/report";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

export function GenerateReportButtons({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.report-generate");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const generate = useMutation({
    mutationFn: (kind: ReportKind) => requestReport(applicationId, kind, locale),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.list(applicationId) });
    },
  });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {analystReportKinds.map((kind) => (
          <Button
            key={kind}
            type="button"
            disabled={generate.isPending}
            onClick={() => {
              generate.mutate(kind);
            }}
          >
            {t(`kinds.${kind}`)}
          </Button>
        ))}
      </div>
      <FormError message={generate.error ? errorMessage(generate.error) : undefined} />
    </div>
  );
}
