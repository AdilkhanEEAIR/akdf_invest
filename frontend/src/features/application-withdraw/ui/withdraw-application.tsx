"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { applicationKeys, withdrawApplication, type Application } from "@/entities/application";
import {
  ConfirmButton,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export function WithdrawApplication({ application }: { application: Application }) {
  const t = useTranslations("features.application-withdraw");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const withdrawal = useMutation({
    mutationFn: () => withdrawApplication(application.id, reason.trim() || null),
    onSuccess: (updated) => {
      toast.show({ title: tToast("withdrawn"), tone: "success" });
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.history(updated.id) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
      setReason("");
    },
  });

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <ConfirmButton
        variant="ghost"
        className="self-start px-0 text-fg-danger hover:bg-transparent hover:text-fg-danger hover:underline"
        tone="danger"
        pending={withdrawal.isPending}
        title={t("confirmTitle", { number: application.number ?? application.title ?? "" })}
        description={t("warning")}
        confirmLabel={withdrawal.isPending ? t("withdrawing") : t("confirm")}
        onConfirm={() => {
          withdrawal.mutate();
        }}
        details={
          <FormField id="withdraw-reason" label={t("reason")}>
            <Textarea
              id="withdraw-reason"
              rows={3}
              maxLength={2000}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </FormField>
        }
      >
        {t("open")}
      </ConfirmButton>
      <FormError message={withdrawal.error ? errorMessage(withdrawal.error) : undefined} />
    </div>
  );
}
