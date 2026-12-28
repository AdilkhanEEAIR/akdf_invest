"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import {
  askAsApplicant,
  askAsGuest,
  QUESTION_MAX_LENGTH,
  QUESTION_MIN_LENGTH,
} from "@/entities/support-question";
import { isApiError } from "@/shared/api";
import { getPathname, Link } from "@/shared/i18n";
import { submitOnEnter } from "@/shared/lib";
import { Button, buttonVariants, Input, Textarea, useErrorMessage } from "@/shared/ui";

interface PersonQuestionProps {
  question: string;
  applicant: boolean;
  focused: boolean;
  onSent: (link: string | null) => void;
  onDecline: () => void;
}

export function PersonQuestion({
  question,
  applicant,
  focused,
  onSent,
  onDecline,
}: PersonQuestionProps) {
  const t = useTranslations("features.assistant-chat.person");
  const tEnter = useTranslations("shared.validation");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(question);
  const [short, setShort] = useState(false);
  const send = useMutation({
    mutationFn: async (value: string) => {
      if (applicant) {
        await askAsApplicant({ question: value, locale });
        return null;
      }
      const code = await askAsGuest({ question: value, locale });
      return `${window.location.origin}${getPathname({ href: "/questions", locale })}#${code}`;
    },
    onSuccess: onSent,
  });

  useEffect(() => {
    if (focused) {
      field.current?.focus();
    }
  }, [focused]);

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (send.isPending) {
      return;
    }
    const value = text.trim();
    if (value.length < QUESTION_MIN_LENGTH) {
      setShort(true);
      field.current?.focus();
      return;
    }
    send.mutate(value);
  };

  let error: string | null = short ? t("tooShort") : null;
  if (send.error) {
    error =
      isApiError(send.error) && send.error.code === "rate_limit.exceeded"
        ? t("limit")
        : errorMessage(send.error);
  }

  return (
    <form
      onSubmit={submit}
      aria-label={t("field")}
      className="flex flex-col gap-2.5 rounded-xl bg-sunken p-3.5 text-sm"
    >
      <p className="font-semibold text-fg">{t("title")}</p>
      <Textarea
        ref={field}
        aria-label={t("field")}
        aria-describedby="person-question-privacy"
        aria-invalid={short || undefined}
        rows={3}
        maxLength={QUESTION_MAX_LENGTH}
        className="resize-none bg-surface"
        value={text}
        onKeyDown={submitOnEnter}
        onChange={(event) => {
          setText(event.target.value);
          setShort(false);
        }}
      />
      <p id="person-question-privacy" className="text-xs text-fg-muted">
        {t("privacy")} {tEnter("enterSends")}
      </p>
      {error ? (
        <p role="alert" className="text-fg-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" loading={send.isPending}>
          {t("send")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDecline}>
          {t("decline")}
        </Button>
      </div>
    </form>
  );
}

export function QuestionSent({ link }: { link: string | null }) {
  const t = useTranslations("features.assistant-chat.person");
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      field.current?.select();
    }
  };

  return (
    <div className="flex flex-col items-start gap-2.5 rounded-xl bg-sunken p-3.5 text-sm">
      <p className="font-semibold text-fg">{t("sent")}</p>
      {link === null ? (
        <>
          <p className="text-fg">{t("applicantHint")}</p>
          <Link
            href="/applicant/questions"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("mine")}
          </Link>
        </>
      ) : (
        <>
          <p className="text-fg">{t("guestHint")}</p>
          <Input
            ref={field}
            readOnly
            aria-label={t("link")}
            value={link}
            className="bg-surface font-mono text-xs"
            onFocus={(event) => {
              event.target.select();
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              void copy(link);
            }}
          >
            {copied ? t("copied") : t("copy")}
          </Button>
          <p className="text-xs text-fg-muted">{t("keep")}</p>
        </>
      )}
    </div>
  );
}
