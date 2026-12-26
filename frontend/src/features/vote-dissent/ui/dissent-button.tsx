"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { addDissent, votingKeys, type VotingRound } from "@/entities/voting";
import { dateTimeFormat } from "@/shared/lib";
import { Button, FormError, Sheet, TextareaField, useErrorMessage, useToast } from "@/shared/ui";

const MIN_TEXT = 20;

export function DissentButton({
  applicationId,
  round,
}: {
  applicationId: string;
  round: VotingRound;
}) {
  const t = useTranslations("features.vote-dissent");
  const locale = useLocale();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const short = text.trim().length < MIN_TEXT;
  const until = dateTimeFormat(locale, { dateStyle: "medium" });
  const sending = useMutation({
    mutationFn: () => addDissent(applicationId, round.position, text.trim()),
    onSuccess: (voting) => {
      toast.show({ title: t("done"), tone: "success" });
      queryClient.setQueryData(votingKeys.detail(applicationId), voting);
      setOpen(false);
    },
  });
  if (!round.can_dissent) {
    return null;
  }
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (!short) {
      sending.mutate();
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
      {round.dissent_until ? (
        <p className="text-xs text-fg-muted">
          {t("until", { date: until.format(new Date(round.dissent_until)) })}
        </p>
      ) : null}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("title")}
        description={t("note")}
        closeLabel={t("close")}
      >
        <form noValidate onSubmit={submit} className="flex flex-col gap-5">
          <TextareaField
            id="dissent-text"
            label={t("text")}
            rows={8}
            maxLength={2000}
            error={checked && short ? t("short", { min: MIN_TEXT }) : undefined}
            value={text}
            onValue={setText}
          />
          <FormError message={sending.error ? errorMessage(sending.error) : undefined} />
          <Button type="submit" loading={sending.isPending}>
            {t("send")}
          </Button>
        </form>
      </Sheet>
    </div>
  );
}
