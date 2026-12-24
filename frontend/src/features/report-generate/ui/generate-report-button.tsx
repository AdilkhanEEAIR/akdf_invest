"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { reportKeys, requestReport, type ReportKind } from "@/entities/report";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

interface GenerateReportButtonProps {
  applicationId: string;
  kind: ReportKind;
  mode: "first" | "again" | "retry";
  variant?: ComponentProps<typeof Button>["variant"];
}

export function GenerateReportButton({
  applicationId,
  kind,
  mode,
  variant = "outline",
}: GenerateReportButtonProps) {
  const t = useTranslations("features.report-generate");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const generate = useMutation({
    mutationFn: () => requestReport(applicationId, kind, locale),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reportKeys.list(applicationId) });
    },
  });

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        size="sm"
        variant={variant}
        loading={generate.isPending}
        aria-label={t("label", { action: t(`modes.${mode}`), kind: t(`kinds.${kind}`) })}
        onClick={() => {
          generate.mutate();
        }}
      >
        {t(`modes.${mode}`)}
      </Button>
      <FormError message={generate.error ? errorMessage(generate.error) : undefined} />
    </div>
  );
}
