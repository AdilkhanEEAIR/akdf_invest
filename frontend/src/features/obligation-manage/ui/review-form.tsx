"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { reviewObligation, type Obligation } from "@/entities/obligation";
import { portfolioKeys } from "@/entities/portfolio-project";
import { Button, ChoiceGroup, FormError, TextareaField, useErrorMessage } from "@/shared/ui";

const actions = {
  submitted: ["accept", "return", "breach", "waive"],
  open: ["accept", "breach", "waive"],
  breached: ["accept", "waive"],
} as const;

type Action = (typeof actions)["submitted"][number];

interface ReviewFormProps {
  item: Obligation;
  onSaved: () => void;
}

export function ReviewForm({ item, onSaved }: ReviewFormProps) {
  const t = useTranslations("features.obligation-manage.review");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const available: readonly Action[] =
    item.status === "submitted" || item.status === "breached" ? actions[item.status] : actions.open;
  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [checked, setChecked] = useState(false);
  const optional = action === "accept" && item.status === "submitted";
  const save = useMutation({
    mutationFn: (chosen: Action) =>
      reviewObligation(item.id, { action: chosen, note: note.trim() || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });
  const noteError = !optional && !note.trim() ? t("noteRequired") : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (action && !noteError) {
          save.mutate(action);
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <ChoiceGroup
        legend={t("legend")}
        options={available.map((value) => ({ value, label: t(`actions.${value}`) }))}
        value={action}
        onValue={setAction}
        error={checked && !action ? t("actionRequired") : undefined}
      />
      <TextareaField
        id="obligation-note"
        label={optional ? t("noteOptional") : t("note")}
        hint={action === "return" ? t("returnHint") : undefined}
        value={note}
        onValue={setNote}
        maxLength={2000}
        error={checked && action ? noteError : undefined}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("save")}
      </Button>
    </form>
  );
}
