"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  applicationKeys,
  updateApplication,
  type Application,
  type ApplicationUpdatePayload,
  type WizardStep,
} from "@/entities/application";

export type StepChanges = Omit<ApplicationUpdatePayload, "version">;

export function useApplicationSave(application: Application) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (changes: StepChanges) =>
      updateApplication(application.id, { ...changes, version: application.version }),
    onSuccess: (updated) => {
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
    },
  });

  return {
    save: mutation.mutateAsync,
    goTo: (step: WizardStep) => {
      mutation.mutate({ current_step: step });
    },
    isPending: mutation.isPending,
    error: mutation.error,
  };
}
