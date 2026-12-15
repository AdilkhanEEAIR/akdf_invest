"use client";

import { useMutation } from "@tanstack/react-query";
import { SendHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { useFundConditions } from "@/entities/fund-profile";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { Button, Textarea } from "@/shared/ui";
import { askAssistant, type ChatTurn } from "../api/assistant-api";

export interface ChatMessage extends ChatTurn {
  citations: string[];
  inScope: boolean;
}

interface AssistantChatProps {
  messages: ChatMessage[];
  onMessages: (messages: ChatMessage[]) => void;
}

interface Question {
  text: string;
  history: ChatTurn[];
  base: ChatMessage[];
}

const suggestionKeys = ["share", "decision", "sectors"] as const;
const BULLET = /^\s*[•*\-–]\s+/;

export const ASSISTANT_MUTATION_KEY = ["assistant-chat"] as const;

type Block = { kind: "text"; line: string } | { kind: "list"; items: string[] };

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      continue;
    }
    const last = blocks.at(-1);
    if (BULLET.test(line)) {
      const item = line.replace(BULLET, "");
      if (last?.kind === "list") {
        last.items.push(item);
      } else {
        blocks.push({ kind: "list", items: [item] });
      }
    } else {
      blocks.push({ kind: "text", line });
    }
  }
  return blocks;
}

function AnswerText({ text, muted }: { text: string; muted: boolean }) {
  return (
    <div className={cn("flex flex-col gap-1.5 break-words", muted ? "text-fg-muted" : "text-fg")}>
      {toBlocks(text).map((block, index) =>
        block.kind === "text" ? (
          <p key={index}>{block.line}</p>
        ) : (
          <ul key={index} className="flex flex-col gap-1">
            {block.items.map((item, position) => (
              <li key={position} className="flex gap-2">
                <span
                  aria-hidden="true"
                  className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-brand"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}

export function AssistantChat({ messages, onMessages }: AssistantChatProps) {
  const t = useTranslations("features.assistant-chat");
  const locale = useLocale();
  const conditions = useFundConditions(locale);
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const ask = useMutation({
    mutationKey: ASSISTANT_MUTATION_KEY,
    mutationFn: (question: Question) => askAssistant(question.text, question.history, locale),
    onSuccess: (answer, question) => {
      onMessages([
        ...question.base,
        {
          role: "assistant",
          content: answer.answer,
          citations: answer.citations,
          inScope: answer.in_scope,
        },
      ]);
    },
  });
  useEffect(() => {
    field.current?.focus();
  }, []);

  useEffect(() => {
    const element = list.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages.length, ask.isPending, ask.isError]);

  const titleOf = (id: string) =>
    conditions.data?.conditions.find((condition) => condition.id === id)?.title ?? id;

  const send = (value: string) => {
    const text = value.trim();
    if (!text || ask.isPending) {
      return;
    }
    const base: ChatMessage[] = [
      ...messages,
      { role: "user", content: text, citations: [], inScope: true },
    ];
    onMessages(base);
    setDraft("");
    ask.mutate({
      text,
      history: messages.map(({ role, content }) => ({ role, content })),
      base,
    });
  };

  const retry = () => {
    if (ask.variables && !ask.isPending) {
      ask.mutate(ask.variables);
    }
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(draft);
  };

  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(draft);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol
        ref={list}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4"
      >
        {messages.length === 0 ? (
          <li className="flex flex-col gap-3">
            <p className="text-sm leading-[1.55] text-fg">{t("intro")}</p>
            <div className="flex flex-col items-start gap-2">
              {suggestionKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={ask.isPending}
                  onClick={() => {
                    send(t(`suggestions.${key}`));
                  }}
                  className="rounded-full border border-line px-3 py-1.5 text-left text-sm text-fg-brand transition-colors duration-(--duration-fast) hover:border-line-brand hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand disabled:opacity-50"
                >
                  {t(`suggestions.${key}`)}
                </button>
              ))}
            </div>
            <p className="text-xs text-fg-muted">{t("privacy")}</p>
          </li>
        ) : null}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <li
              key={`${String(index)}-user`}
              className="assistant-message max-w-[85%] self-end rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm leading-[1.5] break-words whitespace-pre-line text-fg-on-brand"
            >
              <span className="sr-only">{t("roles.user")}: </span>
              {message.content}
            </li>
          ) : (
            <li
              key={`${String(index)}-assistant`}
              className="assistant-message text-sm leading-[1.55]"
            >
              <span className="sr-only">{t("roles.assistant")}: </span>
              <AnswerText text={message.content} muted={!message.inScope} />
              {message.citations.length > 0 ? (
                <>
                  <span className="sr-only">
                    {t("citations", { items: message.citations.map(titleOf).join(", ") })}
                  </span>
                  <span aria-hidden="true" className="mt-2 flex flex-wrap gap-1.5">
                    {message.citations.map((item) => (
                      <span
                        key={item}
                        className="rounded-md border border-line-brand-soft bg-brand-subtle px-2 py-0.5 text-xs font-medium text-fg-brand"
                      >
                        {titleOf(item)}
                      </span>
                    ))}
                  </span>
                </>
              ) : null}
            </li>
          ),
        )}
        {ask.isPending ? (
          <li
            role="status"
            className="assistant-message flex items-center gap-2.5 self-start rounded-2xl rounded-bl-md bg-sunken px-3.5 py-2.5"
          >
            <span aria-hidden="true" className="flex items-center gap-1">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="assistant-dot size-1.5 rounded-full bg-fg-brand"
                  style={{ animationDelay: `${String(dot * 140)}ms` }}
                />
              ))}
            </span>
            <span className="text-xs text-fg-muted">{t("thinking")}</span>
          </li>
        ) : null}
        {ask.isError ? (
          <li
            role="alert"
            className="assistant-message flex flex-col items-start gap-2 rounded-xl bg-danger-soft p-3 text-sm text-fg-danger"
          >
            <p>{t("unavailable")}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="button" size="sm" variant="secondary" onClick={retry}>
                {t("retry")}
              </Button>
              <Link href="/#fund-conditions" className="font-semibold underline underline-offset-4">
                {t("conditionsLink")}
              </Link>
            </div>
          </li>
        ) : null}
      </ol>
      <form onSubmit={submit} className="border-t border-line px-3 pt-3 pb-2">
        <div className="flex items-end gap-2">
          <Textarea
            ref={field}
            aria-label={t("question")}
            placeholder={t("placeholder")}
            maxLength={500}
            rows={1}
            className="max-h-28 min-h-11 flex-1 resize-none rounded-xl"
            value={draft}
            onKeyDown={keyDown}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          <Button
            type="submit"
            size="icon"
            className="rounded-xl"
            aria-label={t("send")}
            loading={ask.isPending}
            disabled={draft.trim() === ""}
          >
            <SendHorizontal aria-hidden="true" />
          </Button>
        </div>
        <p className="mt-1.5 px-1 text-[0.6875rem] text-fg-muted">{t("hint")}</p>
      </form>
    </div>
  );
}
