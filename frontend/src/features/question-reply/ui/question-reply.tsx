"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  ANSWER_MAX_LENGTH,
  ANSWER_MIN_LENGTH,
  answerQuestion,
  closeQuestion,
  questionKeys,
} from "@/entities/support-question";
import { isApiError } from "@/shared/api";
import {
  Button,
  ConfirmDialog,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

function isTaken(error: unknown): boolean {
  return isApiError(error) && error.status === 409;
}

interface QuestionReplyProps {
  questionId: string;
  primary: boolean;
}

export function QuestionReply({ questionId, primary }: QuestionReplyProps) {
  const t = useTranslations("features.question-reply");
  const tToast = useTranslations("shared.toast");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [writing, setWriting] = useState(false);
  const [answer, setAnswer] = useState("");
  const [confirming, setConfirming] = useState<"answer" | "close" | null>(null);
  const finish = useMutation({
    mutationFn: (kind: "answer" | "close") =>
      kind === "answer" ? answerQuestion(questionId, answer.trim()) : closeQuestion(questionId),
    onSuccess: (_question, kind) => {
      toast.show({
        title: tToast(kind === "answer" ? "questionAnswered" : "questionClosed"),
        tone: "success",
      });
    },
    onError: (error) => {
      if (isTaken(error)) {
        toast.show({ title: t("taken"), tone: "info" });
      }
    },
    onSettled: (_question, error) => {
      setConfirming(null);
      if (!error || isTaken(error)) {
        void queryClient.invalidateQueries({ queryKey: questionKeys.staff() });
      }
    },
  });
  const failure = finish.error && !isTaken(finish.error) ? errorMessage(finish.error) : undefined;
  const fieldId = `answer-${questionId}`;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (answer.trim().length >= ANSWER_MIN_LENGTH) {
      setConfirming("answer");
    }
  };

  return (
    <>
      <FormError message={failure} />
      {writing ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormField id={fieldId} label={t("field")} hint={t("hint")}>
            <Textarea
              id={fieldId}
              aria-describedby={`${fieldId}-hint`}
              autoFocus
              rows={4}
              maxLength={ANSWER_MAX_LENGTH}
              value={answer}
              onChange={(event) => {
                setAnswer(event.target.value);
              }}
            />
          </FormField>
          <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
            <Button type="submit" disabled={answer.trim().length < ANSWER_MIN_LENGTH}>
              {t("send")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setWriting(false);
              }}
            >
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
          <Button
            type="button"
            variant={primary ? "default" : "outline"}
            onClick={() => {
              setWriting(true);
            }}
          >
            {t("answer")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setConfirming("close");
            }}
          >
            {t("close")}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming === "answer"}
        onOpenChange={(open) => {
          setConfirming(open ? "answer" : null);
        }}
        title={t("answerConfirm.title")}
        description={t("answerConfirm.description")}
        confirmLabel={t("answerConfirm.action")}
        cancelLabel={t("cancel")}
        pending={finish.isPending}
        onConfirm={() => {
          finish.mutate("answer");
        }}
      />
      <ConfirmDialog
        open={confirming === "close"}
        onOpenChange={(open) => {
          setConfirming(open ? "close" : null);
        }}
        title={t("closeConfirm.title")}
        description={t("closeConfirm.description")}
        confirmLabel={t("closeConfirm.action")}
        cancelLabel={t("cancel")}
        tone="danger"
        pending={finish.isPending}
        onConfirm={() => {
          finish.mutate("close");
        }}
      />
    </>
  );
}
