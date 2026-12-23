"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { applicationKeys, createApplication } from "@/entities/application";
import { useRouter } from "@/shared/i18n";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

interface NewApplicationButtonProps {
  variant?: ComponentProps<typeof Button>["variant"];
}

export function NewApplicationButton({ variant = "default" }: NewApplicationButtonProps) {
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
    <div className="flex w-full flex-col gap-2 @min-[40rem]:w-auto">
      <Button
        type="button"
        variant={variant}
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
