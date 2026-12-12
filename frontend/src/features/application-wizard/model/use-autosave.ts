"use client";

import { useEffect, useRef } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import type { StepChanges, WizardSaver } from "./use-application-save";

export const AUTOSAVE_DELAY_MS = 1500;

interface AutosaveOptions<T extends FieldValues> {
  form: UseFormReturn<T>;
  saver: WizardSaver;
  collect: (values: T) => StepChanges;
}

export function useAutosave<T extends FieldValues>({ form, saver, collect }: AutosaveOptions<T>) {
  const latest = useRef({ saver, collect });

  useEffect(() => {
    latest.current = { saver, collect };
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const changes = () => latest.current.collect(form.getValues());
    const flush = () => {
      if (latest.current.saver.isPending) {
        timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
        return;
      }
      const pending = changes();
      if (Object.keys(pending).length > 0) {
        latest.current.saver.autosave(pending);
      }
    };
    const unsubscribe = form.subscribe({
      formState: { values: true },
      callback: () => {
        clearTimeout(timer);
        timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
      },
    });
    latest.current.saver.registerPending(changes);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      latest.current.saver.registerPending(null);
    };
  }, [form]);
}
