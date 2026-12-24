"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { applicationKeys, type Application } from "@/entities/application";
import { returnToAnalyst, votingKeys } from "@/entities/voting";
import { useRouter } from "@/shared/i18n";
import {
  ConfirmButton,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export const MIN_REASON_LENGTH = 20;

export function ReturnToAnalystButton({ application }: { application: Application }) {
  const t = useTranslations("features.board-vote.return");
  const toast = useToast();
  const router = useRouter();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const returning = useMutation({
    mutationFn: () => returnToAnalyst(application.id, reason.trim()),
    onSuccess: () => {
      toast.show({ title: t("done"), tone: "success" });
      queryClient.removeQueries({ queryKey: votingKeys.detail(application.id) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
      router.push("/board/queue");
    },
  });

  return (
    <div className="flex flex-col gap-2">
      <ConfirmButton
        variant="ghost"
        className="self-start px-0 text-fg-brand hover:bg-transparent hover:underline"
        pending={returning.isPending}
        title={t("title", { number: application.number ?? "—" })}
        description={t("description")}
        confirmLabel={t("confirm")}
        confirmDisabled={reason.trim().length < MIN_REASON_LENGTH}
        onConfirm={() => {
          returning.mutate();
        }}
        details={
          <FormField
            id="return-reason"
            label={t("reason")}
            hint={t("hint", { min: MIN_REASON_LENGTH })}
          >
            <Textarea
              id="return-reason"
              aria-describedby="return-reason-hint"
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
      <FormError message={returning.error ? errorMessage(returning.error) : undefined} />
    </div>
  );
}
