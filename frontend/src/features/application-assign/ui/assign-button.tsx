"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { applicationKeys, assignApplication, type Application } from "@/entities/application";
import { Button, ConfirmButton, FormError, useErrorMessage } from "@/shared/ui";

const ASSIGNABLE = new Set(["in_review", "info_requested"]);

export function AssignButton({
  application,
  currentUserId,
}: {
  application: Application;
  currentUserId: string | null;
}) {
  const t = useTranslations("features.application-assign");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const assignment = useMutation({
    mutationFn: () => assignApplication(application.id),
    onSuccess: (updated) => {
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
    },
  });

  if (!ASSIGNABLE.has(application.status) || application.assigned_analyst_id === currentUserId) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1">
      {application.assigned_analyst_id ? (
        <ConfirmButton
          pending={assignment.isPending}
          title={t("confirm.title")}
          description={t("confirm.description")}
          confirmLabel={t("confirm.action")}
          onConfirm={() => {
            assignment.mutate();
          }}
        >
          {t("take")}
        </ConfirmButton>
      ) : (
        <Button
          type="button"
          disabled={assignment.isPending}
          onClick={() => {
            assignment.mutate();
          }}
        >
          {t("take")}
        </Button>
      )}
      <FormError message={assignment.error ? errorMessage(assignment.error) : undefined} />
    </div>
  );
}
