"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type SyntheticEvent } from "react";
import { fetchCurrentSession, sessionKeys } from "@/entities/session";
import {
  askAsApplicant,
  askAsGuest,
  QUESTION_MAX_LENGTH,
  QUESTION_MIN_LENGTH,
  questionKeys,
} from "@/entities/support-question";
import { isApiError } from "@/shared/api";
import { submitOnEnter } from "@/shared/lib";
import {
  Button,
  fieldA11yProps,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
} from "@/shared/ui";

const FIELD = "person-question";

export function QuestionAskForm({ onSent }: { onSent: (code: string | null) => void }) {
  const t = useTranslations("features.question-ask");
  const tEnter = useTranslations("shared.validation");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const errorMessage = useErrorMessage();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const send = useMutation({
    mutationFn: async (question: string) => {
      const session = await queryClient.query({
        queryKey: sessionKeys.current(),
        queryFn: fetchCurrentSession,
        staleTime: "static",
      });
      if (session?.user.role === "applicant") {
        await askAsApplicant({ question, locale });
        return null;
      }
      return askAsGuest({ question, locale });
    },
    onSuccess: (code) => {
      if (code === null) {
        void queryClient.invalidateQueries({ queryKey: questionKeys.mine() });
      }
      onSent(code);
    },
  });
  const value = text.trim();
  const short = checked && value.length < QUESTION_MIN_LENGTH;
  const error = short ? t("tooShort", { min: QUESTION_MIN_LENGTH }) : undefined;
  const limited = isApiError(send.error) && send.error.code === "rate_limit.exceeded";
  const failure = send.error ? (limited ? t("limit") : errorMessage(send.error)) : undefined;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setChecked(true);
    if (value.length < QUESTION_MIN_LENGTH) {
      field.current?.focus();
    } else if (!send.isPending) {
      send.mutate(value);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-5">
      <FormField
        id={FIELD}
        className="flex-1"
        label={t("field")}
        error={error}
        hint={`${t("privacy")} ${tEnter("enterSends")}`}
        labelAction={
          <span aria-hidden="true" className="text-sm text-fg-muted">
            {t("count", { count: text.length, max: QUESTION_MAX_LENGTH })}
          </span>
        }
      >
        <Textarea
          ref={field}
          {...fieldA11yProps(FIELD, error, true)}
          rows={6}
          maxLength={QUESTION_MAX_LENGTH}
          className="min-h-52 flex-1 p-4 text-lg leading-relaxed"
          value={text}
          onKeyDown={submitOnEnter}
          onBlur={() => {
            setChecked(value !== "");
          }}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </FormField>
      <FormError message={failure} />
      <Button type="submit" size="lg" className="self-start" loading={send.isPending}>
        {t("send")}
      </Button>
    </form>
  );
}
