"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { applicationKeys, createApplication } from "@/entities/application";
import { useRouter } from "@/shared/i18n";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

export function NewApplicationButton() {
  const t = useTranslations("features.application-create");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const creation = useMutation({
    mutationFn: createApplication,
    onSuccess: (application) => {
      queryClient.setQueryData(applicationKeys.detail(application.id), application);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
      router.push(`/applicant/applications/${application.id}/edit`);
    },
  });

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        disabled={creation.isPending}
        onClick={() => {
          creation.mutate();
        }}
      >
        {creation.isPending ? t("creating") : t("create")}
      </Button>
      <FormError message={creation.error ? errorMessage(creation.error) : undefined} />
    </div>
  );
}
