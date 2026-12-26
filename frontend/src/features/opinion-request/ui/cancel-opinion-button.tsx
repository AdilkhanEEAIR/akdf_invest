"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { cancelOpinion, opinionKeys, type ExpertOpinion } from "@/entities/expert-opinion";
import { ConfirmButton, FormError, useErrorMessage, useToast } from "@/shared/ui";

export function CancelOpinionButton({ opinion }: { opinion: ExpertOpinion }) {
  const t = useTranslations("features.opinion-request.cancel");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const cancelling = useMutation({
    mutationFn: () => cancelOpinion(opinion.id),
    onSuccess: () => {
      toast.show({ title: t("done"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: opinionKeys.all });
    },
  });
  return (
    <>
      <ConfirmButton
        variant="ghost"
        size="sm"
        tone="danger"
        title={t("title")}
        description={t("description", { name: opinion.assigned_to_name ?? "" })}
        confirmLabel={t("confirm")}
        pending={cancelling.isPending}
        onConfirm={() => {
          cancelling.mutate();
        }}
      >
        {t("open")}
      </ConfirmButton>
      <FormError message={cancelling.error ? errorMessage(cancelling.error) : undefined} />
    </>
  );
}
