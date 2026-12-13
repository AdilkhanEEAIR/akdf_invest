"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { applicationKeys, withdrawApplication, type Application } from "@/entities/application";
import { Button, FormError, FormField, Textarea, useErrorMessage, useToast } from "@/shared/ui";

export function WithdrawApplication({ application }: { application: Application }) {
  const t = useTranslations("features.application-withdraw");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const withdrawal = useMutation({
    mutationFn: () => withdrawApplication(application.id, reason.trim() || null),
    onSuccess: (updated) => {
      toast.show({ title: tToast("withdrawn"), tone: "success" });
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.history(updated.id) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
      setOpen(false);
    },
  });

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-fg-danger/30 p-4">
      <p className="text-sm">{t("warning")}</p>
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
      <FormError message={withdrawal.error ? errorMessage(withdrawal.error) : undefined} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          disabled={withdrawal.isPending}
          onClick={() => {
            withdrawal.mutate();
          }}
        >
          {withdrawal.isPending ? t("withdrawing") : t("confirm")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={withdrawal.isPending}
          onClick={() => {
            setOpen(false);
          }}
        >
          {t("cancel")}
        </Button>
      </div>
    </div>
  );
}
