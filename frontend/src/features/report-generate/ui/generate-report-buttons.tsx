"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { analystReportKinds, reportKeys, requestReport, type ReportKind } from "@/entities/report";
import { useVoting } from "@/entities/voting";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

interface GenerateReportButtonsProps {
  applicationId: string;
  protocolOnly?: boolean;
}

export function GenerateReportButtons({
  applicationId,
  protocolOnly = false,
}: GenerateReportButtonsProps) {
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

  const voting = useVoting(applicationId);
  const finished = voting.data?.rounds.some((round) => round.closed_at !== null) ?? false;
  const kinds: ReportKind[] = [
    ...(protocolOnly ? [] : analystReportKinds),
    ...(finished ? (["board_protocol"] as const) : []),
  ];

  if (kinds.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {kinds.map((kind) => (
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
