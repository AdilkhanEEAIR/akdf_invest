"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  letterKeys,
  replyToLetter,
  replyTemplates,
  type Letter,
  type ReplyTemplate,
} from "@/entities/letter";
import { isApiError } from "@/shared/api";
import { Button, ChoiceGroup, Form, FormError, useErrorMessage, useToast } from "@/shared/ui";

const withoutApplication: readonly ReplyTemplate[] = ["received", "blank"];

interface ReplyFormProps {
  letter: Letter;
  onReplied: (reply: Letter) => void;
}

export function ReplyForm({ letter, onReplied }: ReplyFormProps) {
  const t = useTranslations("features.letter-process.reply");
  const tToast = useTranslations("shared.toast.letter");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [template, setTemplate] = useState<ReplyTemplate>("received");
  const reply = useMutation({
    mutationFn: () => replyToLetter(letter.id, template),
    onSuccess: (made) => {
      toast.show({ title: tToast("reply"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: letterKeys.all });
      onReplied(made);
    },
  });
  const nothingMissing =
    isApiError(reply.error) &&
    reply.error.details.some((detail) => detail.code === "nothing_missing");
  const templates = letter.application ? replyTemplates : withoutApplication;

  return (
    <Form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        reply.mutate();
      }}
    >
      <FormError
        message={
          reply.error
            ? nothingMissing
              ? t("nothingMissing")
              : errorMessage(reply.error)
            : undefined
        }
      />
      <ChoiceGroup
        legend={t("template")}
        className="grid-cols-2"
        options={templates.map((value) => ({ value, label: t(`templates.${value}`) }))}
        value={template}
        onValue={(value) => {
          reply.reset();
          setTemplate(value);
        }}
      />
      <p className="text-sm text-fg-muted">{t(`about.${template}`)}</p>
      {letter.application ? null : <p className="text-sm text-fg-muted">{t("noApplication")}</p>}
      <Button type="submit" className="w-fit" loading={reply.isPending}>
        {t("submit")}
      </Button>
    </Form>
  );
}
