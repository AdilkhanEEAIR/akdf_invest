"use client";

import { useMutation } from "@tanstack/react-query";
import { SendHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { Button, Spinner, Textarea } from "@/shared/ui";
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
      <ol className="-mx-1 flex flex-1 flex-col gap-2.5 overflow-y-auto px-1" aria-live="polite">
        {messages.length === 0 ? <li className="text-sm text-fg-muted">{t("intro")}</li> : null}
        {messages.map((message, index) => (
          <li
            key={`${String(index)}-${message.role}`}
            className={cn(
              "max-w-[85%] px-3.5 py-2.5 text-sm",
              message.role === "user"
                ? "self-end rounded-2xl rounded-br-md bg-brand text-fg-on-brand"
                : "self-start rounded-2xl rounded-bl-md bg-sunken text-fg",
            )}
          >
            <span className="sr-only">{t(`roles.${message.role}`)}: </span>
            <span className="whitespace-pre-line">{message.content}</span>
            {message.citations.length > 0 ? (
              <>
                <span className="sr-only">
                  {t("citations", { items: message.citations.join(", ") })}
                </span>
                <span aria-hidden="true" className="mt-2 flex flex-wrap gap-1">
                  {message.citations.map((item) => (
                    <span
                      key={item}
                      className="rounded-full bg-highlight px-2 py-0.5 text-xs font-medium text-fg-on-highlight"
                    >
                      {item}
                    </span>
                  ))}
                </span>
              </>
            ) : null}
          </li>
        ))}
        {ask.isPending ? (
          <li
            role="status"
            className="inline-flex items-center gap-2 self-start text-sm text-fg-muted"
          >
            <Spinner className="text-fg-brand" />
            {t("thinking")}
          </li>
        ) : null}
      </ol>
      {ask.isError ? (
        <div
          role="alert"
          className="flex flex-col gap-1 rounded-xl bg-danger-soft p-3 text-sm text-fg-danger"
        >
          <p>{t("unavailable")}</p>
          <Link href="/#fund-conditions" className="font-semibold underline underline-offset-4">
            {t("conditionsLink")}
          </Link>
        </div>
      ) : null}
      <form onSubmit={submit} className="flex items-end gap-2">
        <Textarea
          aria-label={t("question")}
          placeholder={t("placeholder")}
          maxLength={500}
          rows={2}
          className="min-h-0 flex-1 resize-none"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
        <Button
          type="submit"
          size="icon"
          aria-label={ask.isError ? t("retry") : t("send")}
          disabled={ask.isPending || draft.trim() === ""}
        >
          <SendHorizontal aria-hidden="true" />
        </Button>
      </form>
    </div>
  );
}
