"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { applicationKeys, sendToCommittee, type Application } from "@/entities/application";
import { isApiError } from "@/shared/api";
import { ConfirmButton, FormError, useErrorMessage, useToast } from "@/shared/ui";

const conditionKeys = [
  "conclusion",
  "rule_evaluation",
  "open_info_request",
  "review_stages",
] as const;

function isCondition(field: string): field is (typeof conditionKeys)[number] {
  return conditionKeys.some((key) => key === field);
}

export function SendToCommitteeButton({ application }: { application: Application }) {
  const t = useTranslations("features.send-to-committee");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const sending = useMutation({
    mutationFn: () => sendToCommittee(application.id),
    onSuccess: (updated) => {
      toast.show({ title: tToast("sentToCommittee"), tone: "success" });
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.history(updated.id) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
    },
  });

  if (application.status !== "in_review") {
    return null;
  }
  const missing = isApiError(sending.error)
    ? sending.error.details.map((detail) => detail.field).filter(isCondition)
    : [];

  return (
    <div className="flex flex-col gap-1">
      <ConfirmButton
        variant="secondary"
        pending={sending.isPending}
        title={t("confirm.title", { number: application.number ?? "" })}
        description={t("confirm.description")}
        confirmLabel={t("confirm.action")}
        onConfirm={() => {
          sending.mutate();
        }}
      >
        {t("send")}
      </ConfirmButton>
      <FormError
        message={
          missing.length > 0
            ? missing.map((key) => t(`missing.${key}`)).join(" ")
            : sending.error
              ? errorMessage(sending.error)
              : undefined
        }
      />
    </div>
  );
}
