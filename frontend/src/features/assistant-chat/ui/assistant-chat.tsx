"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { Link } from "@/shared/i18n";
import { Button, Textarea } from "@/shared/ui";
import { askAssistant, type ChatTurn } from "../api/assistant-api";

export interface ChatMessage extends ChatTurn {
  citations: string[];
}

interface AssistantChatProps {
  messages: ChatMessage[];
  onMessages: (messages: ChatMessage[]) => void;
}

export function AssistantChat({ messages, onMessages }: AssistantChatProps) {
  const t = useTranslations("features.assistant-chat");
  const locale = useLocale();
  const [draft, setDraft] = useState("");
  const ask = useMutation({
    mutationFn: (question: string) =>
      askAssistant(
        question,
        messages.map(({ role, content }) => ({ role, content })),
        locale,
      ),
    onSuccess: (answer, question) => {
      onMessages([
        ...messages,
        { role: "user", content: question, citations: [] },
        { role: "assistant", content: answer.answer, citations: answer.citations },
      ]);
      setDraft("");
    },
  });

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = draft.trim();
    if (question) {
      ask.mutate(question);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <ol className="flex flex-1 flex-col gap-2 overflow-y-auto" aria-live="polite">
        {messages.length === 0 ? (
          <li className="text-muted-foreground text-sm">{t("intro")}</li>
        ) : null}
        {messages.map((message, index) => (
          <li
            key={`${String(index)}-${message.role}`}
            className={
              message.role === "user"
                ? "self-end rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground"
                : "self-start rounded-lg bg-muted px-3 py-2 text-sm"
            }
          >
            <span className="sr-only">{t(`roles.${message.role}`)}: </span>
            <span className="whitespace-pre-line">{message.content}</span>
            {message.citations.length > 0 ? (
              <span className="text-muted-foreground mt-1 block text-xs">
                {t("citations", { items: message.citations.join(", ") })}
              </span>
            ) : null}
          </li>
        ))}
        {ask.isPending ? (
          <li role="status" className="text-muted-foreground text-sm">
            {t("thinking")}
          </li>
        ) : null}
      </ol>
      {ask.isError ? (
        <div role="alert" className="rounded-md border border-destructive/40 p-2 text-sm">
          <p>{t("unavailable")}</p>
          <Link href="/#fund-conditions-title" className="underline underline-offset-4">
            {t("conditionsLink")}
          </Link>
        </div>
      ) : null}
      <form onSubmit={submit} className="flex flex-col gap-2">
        <Textarea
          aria-label={t("question")}
          placeholder={t("placeholder")}
          maxLength={500}
          rows={2}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
        <Button type="submit" disabled={ask.isPending || draft.trim() === ""}>
          {ask.isError ? t("retry") : t("send")}
        </Button>
      </form>
    </div>
  );
}
