"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  opinionKeys,
  submitOpinion,
  verdicts,
  type ExpertOpinion,
  type OpinionVerdict,
} from "@/entities/expert-opinion";
import {
  Button,
  ChoiceGroup,
  ConfirmDialog,
  FormError,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const MIN_BODY = 20;

export function OpinionForm({ opinion }: { opinion: ExpertOpinion }) {
  const t = useTranslations("features.opinion-submit");
  const tVerdict = useTranslations("entities.expert-opinion.verdicts");
  const tConfirm = useTranslations("shared.confirm");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [verdict, setVerdict] = useState<OpinionVerdict | null>(null);
  const [body, setBody] = useState("");
  const [checked, setChecked] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const short = body.trim().length < MIN_BODY;
  const sending = useMutation({
    mutationFn: (value: OpinionVerdict) =>
      submitOpinion(opinion.id, { verdict: value, body: body.trim() }),
    onSuccess: () => {
      toast.show({ title: t("sent"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: opinionKeys.all });
    },
    onSettled: () => {
      setConfirming(false);
    },
  });
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (verdict !== null && !short) {
      setConfirming(true);
    }
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 shadow-slab"
    >
      <h2 className="font-serif text-xl leading-7 font-semibold text-fg">{t("title")}</h2>
      <ChoiceGroup
        legend={t("verdict")}
        options={verdicts.map((value) => ({ value, label: tVerdict(value) }))}
        value={verdict}
        onValue={setVerdict}
        error={checked && verdict === null ? t("chooseVerdict") : undefined}
      />
      <TextareaField
        id="opinion-body"
        label={t("body")}
        hint={t("bodyHint")}
        error={checked && short ? t("shortBody", { min: MIN_BODY }) : undefined}
        rows={10}
        maxLength={5000}
        value={body}
        onValue={setBody}
      />
      <FormError message={sending.error ? errorMessage(sending.error) : undefined} />
      <Button type="submit">{t("send")}</Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("confirm.title")}
        description={t("confirm.description")}
        confirmLabel={t("send")}
        cancelLabel={tConfirm("cancel")}
        pending={sending.isPending}
        onConfirm={() => {
          if (verdict) {
            sending.mutate(verdict);
          }
        }}
      />
    </form>
  );
}
