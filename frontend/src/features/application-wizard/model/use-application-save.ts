"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import {
  applicationKeys,
  updateApplication,
  type Application,
  type ApplicationUpdatePayload,
  type WizardStep,
} from "@/entities/application";

export type StepChanges = Omit<ApplicationUpdatePayload, "version">;
export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface WizardSaver {
  save: (changes: StepChanges) => Promise<Application>;
  autosave: (changes: StepChanges) => void;
  registerPending: (collect: (() => StepChanges) | null) => void;
  isPending: boolean;
}

export function useApplicationSave(application: Application) {
  const queryClient = useQueryClient();
  const pending = useRef<(() => StepChanges) | null>(null);
  const mutation = useMutation({
    mutationFn: (changes: StepChanges) =>
      updateApplication(application.id, { ...changes, version: application.version }),
    onSuccess: (updated) => {
      queryClient.setQueryData(applicationKeys.detail(updated.id), updated);
    },
  });
  const withPending = (changes: StepChanges): StepChanges => ({
    ...(pending.current?.() ?? {}),
    ...changes,
  });

  const saver: WizardSaver = {
    save: (changes) => mutation.mutateAsync(withPending(changes)),
    autosave: (changes) => {
      mutation.mutate(changes);
    },
    registerPending: (collect) => {
      pending.current = collect;
    },
    isPending: mutation.isPending,
  };

  let status: SaveStatus = "idle";
  if (mutation.isPending) {
    status = "saving";
  } else if (mutation.isError) {
    status = "error";
  } else if (mutation.isSuccess) {
    status = "saved";
  }

  return {
    saver,
    goTo: (step: WizardStep) => {
      mutation.mutate(withPending({ current_step: step }));
    },
    retry: () => {
      if (mutation.variables) {
        mutation.mutate({ ...mutation.variables, ...(pending.current?.() ?? {}) });
      }
    },
    status,
    error: mutation.error,
  };
}
