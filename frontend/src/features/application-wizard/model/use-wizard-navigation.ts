"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  applicationKeys,
  updateApplication,
  type Application,
  type WizardStep,
} from "@/entities/application";

export function useWizardNavigation(application: Application) {
  const queryClient = useQueryClient();
  const navigation = useMutation({
    mutationFn: (step: WizardStep) =>
      updateApplication(application.id, { version: application.version, current_step: step }),
    onSuccess: (updated) => {
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
    },
  });

  return {
    goTo: (step: WizardStep) => {
      navigation.mutate(step);
    },
    isPending: navigation.isPending,
    error: navigation.error,
  };
}
