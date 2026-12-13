"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { exitProject, portfolioKeys, type ProjectDetail } from "@/entities/portfolio-project";
import {
  Button,
  ConfirmDialog,
  FormError,
  FormField,
  Input,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export function ExitForm({ project }: { project: ProjectDetail }) {
  const t = useTranslations("features.portfolio-exit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const exit = useMutation({
    mutationFn: () => exitProject(project.id, { exited_at: date, exit_note: note }),
    onSuccess: (saved) => {
      toast.show({ title: tToast("exitSaved"), tone: "success" });
      queryClient.setQueryData(portfolioKeys.project(project.id), saved);
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
    },
  });

  if (project.status === "exited") {
    return null;
  }

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConfirming(true);
  };

  return (
    <form
      onSubmit={submit}
      className="flex max-w-2xl flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-6 shadow-xs"
    >
      <h2 className="text-lg font-semibold text-fg">{t("title")}</h2>
      <FormField id="exit-date" label={t("date")}>
        <Input
          id="exit-date"
          type="date"
          required
          min={project.investment_date}
          value={date}
          onChange={(event) => {
            setDate(event.target.value);
          }}
        />
      </FormField>
      <FormField id="exit-note" label={t("note")}>
        <Textarea
          id="exit-note"
          required
          minLength={3}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </FormField>
      <FormError message={exit.error ? errorMessage(exit.error) : undefined} />
      <Button type="submit" variant="outline" className="w-fit" loading={exit.isPending}>
        {t("submit")}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("confirm.title", { title: project.title })}
        description={t("confirm.description")}
        confirmLabel={t("confirm.action")}
        cancelLabel={t("confirm.cancel")}
        pending={exit.isPending}
        onConfirm={() => {
          exit.mutate(undefined, {
            onSettled: () => {
              setConfirming(false);
            },
          });
        }}
      />
    </form>
  );
}
