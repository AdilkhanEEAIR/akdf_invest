"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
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
import { submitOnEnter } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  fieldA11yProps,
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
  const tEnter = useTranslations("shared.validation");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [writing, setWriting] = useState(false);
  const [answer, setAnswer] = useState("");
  const [short, setShort] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const finish = useMutation({
    mutationFn: (kind: "answer" | "close") =>
      kind === "answer" ? answerQuestion(questionId, answer.trim()) : closeQuestion(questionId),
    onSuccess: (_question, kind) => {
      toast.show({
        title: tToast(kind === "answer" ? "questionAnswered" : "questionClosed"),
        tone: "success",
        ...(kind === "answer" ? { icon: Send } : {}),
      });
    },
    onError: (error) => {
      if (isTaken(error)) {
        toast.show({ title: t("taken"), tone: "info" });
      }
    },
    onSettled: (_question, error) => {
      setConfirming(false);
      if (!error || isTaken(error)) {
        void queryClient.invalidateQueries({ queryKey: questionKeys.staff() });
      }
    },
  });
  const failure = finish.error && !isTaken(finish.error) ? errorMessage(finish.error) : undefined;
  const fieldId = `answer-${questionId}`;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const enough = answer.trim().length >= ANSWER_MIN_LENGTH;
    setShort(!enough);
    if (enough && !finish.isPending) {
      finish.mutate("answer");
    }
  };

  return (
    <>
      <FormError message={failure} />
      {writing ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormField
            id={fieldId}
            label={t("field")}
            hint={`${t("hint")} ${tEnter("enterSends")}`}
            error={short ? t("short", { min: ANSWER_MIN_LENGTH }) : undefined}
          >
            <Textarea
              {...fieldA11yProps(fieldId, short ? "short" : undefined, true)}
              autoFocus
              rows={4}
              maxLength={ANSWER_MAX_LENGTH}
              value={answer}
              onKeyDown={submitOnEnter}
              onChange={(event) => {
                setAnswer(event.target.value);
                setShort(false);
              }}
            />
          </FormField>
          <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
            <Button type="submit" loading={finish.isPending}>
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
              setConfirming(true);
            }}
          >
            {t("close")}
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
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
