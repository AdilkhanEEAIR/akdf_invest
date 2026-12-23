"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { applicationKeys, sendToCommittee, type Application } from "@/entities/application";
import { useDocumentItems } from "@/entities/document";
import { isApiError } from "@/shared/api";
import { ConfirmButton, FormError, useErrorMessage, useToast } from "@/shared/ui";

const conditionKeys = [
  "conclusion",
  "rule_evaluation",
  "open_info_request",
  "review_stages",
  "proposal",
  "quorum",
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
  const checklist = useDocumentItems(application.id);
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
  const pending = (checklist.data?.items ?? [])
    .filter((item) => item.requirement.required_for !== "optional" && item.status !== "accepted")
    .map((item) => item.requirement.name);

  return (
    <div className="flex flex-col gap-1">
      <ConfirmButton
        variant="secondary"
        pending={sending.isPending}
        disabled={pending.length > 0}
        title={t("confirm.title", { number: application.number ?? "" })}
        description={t("confirm.description")}
        confirmLabel={t("confirm.action")}
        onConfirm={() => {
          sending.mutate();
        }}
      >
        {t("send")}
      </ConfirmButton>
      {pending.length > 0 ? (
        <p className="max-w-xs text-xs text-fg-muted">
          {t("documents", { names: pending.join(", ") })}
        </p>
      ) : null}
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
