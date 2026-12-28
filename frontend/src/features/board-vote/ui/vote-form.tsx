"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { applicationKeys, type Application } from "@/entities/application";
import { decisionKeys } from "@/entities/decision";
import {
  castVote,
  useRejectionReasons,
  voteChoices,
  votingKeys,
  type VoteChoice,
} from "@/entities/voting";
import { useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  fieldA11yProps,
  FormError,
  FormField,
  NativeSelect,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { ConflictWarning } from "./conflict-warning";

const OTHER_REASON = "other";

export function VoteForm({ application }: { application: Application }) {
  const t = useTranslations("features.board-vote");
  const tVoting = useTranslations("entities.voting");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const reasons = useRejectionReasons(locale);
  const [choice, setChoice] = useState<VoteChoice | null>(null);
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const vote = useMutation({
    mutationFn: (value: VoteChoice) =>
      castVote(application.id, {
        choice: value,
        reason_code: value === "against" ? reason : null,
        comment: comment.trim() || null,
      }),
    onSuccess: (voting) => {
      queryClient.setQueryData(votingKeys.detail(application.id), voting);
      void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
      if (voting.rounds[0]?.result === "no_quorum") {
        toast.show({ title: t("noQuorum"), tone: "info" });
        router.push("/board/queue");
        return;
      }
      toast.show({ title: t("saved"), tone: "success" });
      for (const queryKey of [
        applicationKeys.detail(application.id),
        applicationKeys.stages(application.id),
        decisionKeys.detail(application.id),
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  const needsReason = choice === "against";
  const needsComment = choice === "recused" || (needsReason && reason === OTHER_REASON);
  const choiceError = submitted && choice === null ? t("validation.choice") : undefined;
  const reasonError =
    submitted && needsReason && reason === "" ? t("validation.reason") : undefined;
  const commentError =
    submitted && needsComment && comment.trim() === "" ? t("validation.comment") : undefined;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    const incomplete =
      choice === null || (needsReason && reason === "") || (needsComment && comment.trim() === "");
    if (!incomplete) {
      setConfirming(true);
    }
  };

  const choose = (value: VoteChoice) => {
    setChoice(value);
    setSubmitted(false);
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <ConflictWarning
        applicationId={application.id}
        recused={choice === "recused"}
        onRecuse={() => {
          choose("recused");
          document.querySelector<HTMLInputElement>('input[name="vote"][value="recused"]')?.focus();
        }}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-fg">{t("question")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {voteChoices.map((value) => (
            <label
              key={value}
              className={cn(
                "flex min-h-12 cursor-pointer items-center justify-center rounded-lg border-2 px-3 text-center text-sm font-semibold transition-[translate,box-shadow,background-color,border-color,color] duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-line-brand",
                choice === value
                  ? "border-brand bg-brand text-fg-on-brand shadow-well"
                  : "border-line-field bg-surface text-fg shadow-tile hover:border-line-brand active:translate-y-0.5 active:shadow-none",
              )}
            >
              <input
                type="radio"
                name="vote"
                value={value}
                checked={choice === value}
                className="sr-only"
                onChange={() => {
                  choose(value);
                }}
              />
              {tVoting(`choices.${value}`)}
            </label>
          ))}
        </div>
        {choiceError ? <p className="text-sm text-fg-danger">{choiceError}</p> : null}
      </fieldset>
      {needsReason ? (
        <FormField id="vote-reason" label={t("reason")} error={reasonError}>
          <NativeSelect
            {...fieldA11yProps("vote-reason", reasonError)}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          >
            <option value="">{t("chooseReason")}</option>
            {(reasons.data ?? []).map((item) => (
              <option key={item.code} value={item.code}>
                {item.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      ) : null}
      {choice === null ? null : (
        <FormField
          id="vote-comment"
          label={needsComment ? t("comment") : t("commentOptional")}
          hint={t("commentHint")}
          error={commentError}
        >
          <Textarea
            {...fieldA11yProps("vote-comment", commentError, true)}
            rows={3}
            maxLength={2000}
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
            }}
          />
        </FormField>
      )}
      <FormError message={vote.error ? errorMessage(vote.error) : undefined} />
      <Button type="submit" loading={vote.isPending}>
        {t("submit")}
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("confirmTitle", { choice: choice ? tVoting(`choices.${choice}`) : "" })}
        description={t("confirmDescription")}
        confirmLabel={t("confirm")}
        cancelLabel={tConfirm("cancel")}
        onConfirm={() => {
          setConfirming(false);
          if (choice) {
            vote.mutate(choice);
          }
        }}
      />
    </form>
  );
}
