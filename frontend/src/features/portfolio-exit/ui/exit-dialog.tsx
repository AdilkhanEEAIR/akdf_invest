"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { exitProject, portfolioKeys, type ProjectDetail } from "@/entities/portfolio-project";
import { dayFormat } from "@/shared/lib";
import {
  ConfirmDialog,
  FormError,
  FormField,
  Input,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const MIN_NOTE = 3;

interface ExitDialogProps {
  project: ProjectDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ExitDialog({ project, open, onOpenChange }: ExitDialogProps) {
  const t = useTranslations("features.portfolio-exit");
  const day = dayFormat(useLocale());
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const exit = useMutation({
    mutationFn: () => exitProject(project.id, { exited_at: date, exit_note: note.trim() }),
    onSuccess: (saved) => {
      toast.show({ title: tToast("exitSaved"), tone: "success" });
      onOpenChange(false);
      queryClient.setQueryData(portfolioKeys.project(project.id), saved);
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
    },
  });
  const ready = date >= project.investment_date && note.trim().length >= MIN_NOTE;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      tone="danger"
      title={t("confirm.title", { title: project.title })}
      description={t("confirm.description")}
      confirmLabel={t("confirm.action")}
      cancelLabel={t("confirm.cancel")}
      pending={exit.isPending}
      confirmDisabled={!ready}
      onConfirm={() => {
        exit.mutate();
      }}
    >
      <FormField
        id="exit-date"
        label={t("date")}
        hint={t("dateHint", { date: day(project.investment_date) })}
      >
        <Input
          id="exit-date"
          type="date"
          min={project.investment_date}
          aria-describedby="exit-date-hint"
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
          }}
        />
      </FormField>
      <FormField id="exit-note" label={t("note")}>
        <Textarea
          id="exit-note"
          maxLength={2000}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </FormField>
      <FormError message={exit.error ? errorMessage(exit.error) : undefined} />
    </ConfirmDialog>
  );
}
