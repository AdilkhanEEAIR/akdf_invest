"use client";

import { useMutation } from "@tanstack/react-query";
import { FileText, Paperclip, SendHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type SyntheticEvent,
} from "react";
import { useFundConditions } from "@/entities/fund-profile";
import { useCurrentSession } from "@/entities/session";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { Button, Textarea, useErrorMessage } from "@/shared/ui";
import {
  askAssistant,
  isAllowedFile,
  MAX_FILE_BYTES,
  readDocument,
  type AnswerRating,
  type AnswerSource,
  type Attachment,
  type ChatTurn,
} from "../api/assistant-api";
import { AnswerSources, RatingButtons } from "./answer-extras";
import { ContextLine, FileChip } from "./file-chip";
import { PersonQuestion, QuestionSent } from "./person-question";

export interface ChatMessage extends ChatTurn {
  citations: string[];
  inScope: boolean;
  attachment: string | null;
  needsPerson: boolean;
  sent: { link: string | null } | null;
  sources: AnswerSource[];
  dialogId: string | null;
  rating: AnswerRating | null;
}

const plainMessage: ChatMessage = {
  role: "assistant",
  content: "",
  citations: [],
  inScope: true,
  attachment: null,
  needsPerson: false,
  sent: null,
  sources: [],
  dialogId: null,
  rating: null,
};

interface AssistantChatProps {
  messages: ChatMessage[];
  onMessages: (messages: ChatMessage[]) => void;
  document: Attachment | null;
  onDocument: (document: Attachment | null) => void;
}

interface Question {
  text: string;
  history: ChatTurn[];
  base: ChatMessage[];
  document: Attachment | null;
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

export function AssistantChat({ messages, onMessages, document, onDocument }: AssistantChatProps) {
  const t = useTranslations("features.assistant-chat");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const conditions = useFundConditions(locale);
  const session = useCurrentSession();
  const list = useRef<HTMLOListElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [ready, setReady] = useState<Attachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [personOpen, setPersonOpen] = useState(false);
  const ask = useMutation({
    mutationKey: ASSISTANT_MUTATION_KEY,
    mutationFn: (question: Question) =>
      askAssistant(question.text, question.history, locale, question.document),
    onSuccess: (answer, question) => {
      onMessages([
        ...question.base,
        {
          ...plainMessage,
          content: answer.answer,
          citations: answer.citations,
          inScope: answer.in_scope,
          needsPerson: answer.needs_person,
          sources: answer.sources,
          dialogId: answer.dialog_id,
        },
      ]);
    },
  });
  const read = useMutation({
    mutationFn: readDocument,
    onSuccess: (attachment) => {
      setReady(attachment);
    },
    onError: (error) => {
      setFileError(errorMessage(error));
    },
  });

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    setFileError(null);
    setReady(null);
    if (!isAllowedFile(file)) {
      setFileError(t("file.type"));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError(t("file.size"));
      return;
    }
    read.mutate(file);
  };

  useEffect(() => {
    field.current?.focus();
  }, []);

  const last = messages.at(-1);
  const asked = messages.filter((message) => message.role === "user").at(-1);
  const role = session.data?.user.role;
  const canAskPerson =
    asked !== undefined &&
    !ask.isPending &&
    session.data !== undefined &&
    (role === undefined || role === "applicant");
  const personShown = canAskPerson && (personOpen || last?.needsPerson === true);

  useEffect(() => {
    const element = list.current;
    if (element) {
      element.scrollTop = element.scrollHeight;
    }
  }, [messages.length, ask.isPending, ask.isError, personShown]);

  const titleOf = (id: string) =>
    conditions.data?.conditions.find((condition) => condition.id === id)?.title ?? id;

  const send = (value: string) => {
    const text = value.trim() || (ready ? t("file.defaultQuestion") : "");
    if (!text || ask.isPending || read.isPending) {
      return;
    }
    const base: ChatMessage[] = [
      ...messages,
      {
        ...plainMessage,
        role: "user",
        content: text,
        attachment: ready?.name ?? null,
      },
    ];
    onMessages(base);
    setDraft("");
    setFileError(null);
    setPersonOpen(false);
    if (ready) {
      onDocument(ready);
      setReady(null);
    }
    ask.mutate({
      text,
      history: messages
        .filter((message) => message.sent === null)
        .map(({ role, content }) => ({ role, content })),
      base,
      document: ready ?? document,
    });
  };

  const retry = () => {
    if (ask.variables && !ask.isPending) {
      ask.mutate(ask.variables);
    }
  };

  const closePerson = (added: ChatMessage[]) => {
    setPersonOpen(false);
    onMessages([...messages.map((message) => ({ ...message, needsPerson: false })), ...added]);
    field.current?.focus();
  };

  const setRating = (index: number, rating: AnswerRating) => {
    onMessages(
      messages.map((message, position) =>
        position === index
          ? {
              ...message,
              rating,
              needsPerson:
                message.needsPerson || (rating === "down" && index === messages.length - 1),
            }
          : message,
      ),
    );
  };

  const personLink = (
    <button
      type="button"
      onClick={() => {
        setPersonOpen(true);
      }}
      className="rounded-sm text-sm font-medium text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
    >
      {t("person.ask")}
    </button>
  );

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
          message.sent ? (
            <li key={`${String(index)}-sent`} className="assistant-message">
              <QuestionSent link={message.sent.link} />
            </li>
          ) : message.role === "user" ? (
            <li
              key={`${String(index)}-user`}
              className="assistant-message max-w-[85%] self-end rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm leading-[1.5] break-words whitespace-pre-line text-fg-on-brand"
            >
              <span className="sr-only">{t("roles.user")}: </span>
              {message.attachment ? (
                <span className="mb-1 flex items-center gap-1.5 text-xs opacity-85">
                  <FileText aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{message.attachment}</span>
                </span>
              ) : null}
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
              {message.sources.length > 0 ? <AnswerSources sources={message.sources} /> : null}
              {message.inScope && message.dialogId ? (
                <RatingButtons
                  dialogId={message.dialogId}
                  rating={message.rating}
                  onRated={(rating) => {
                    setRating(index, rating);
                  }}
                />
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
              {canAskPerson && !personShown ? personLink : null}
            </div>
          </li>
        ) : null}
        {personShown ? (
          <li className="assistant-message">
            <PersonQuestion
              question={last?.sent ? "" : asked.content}
              applicant={role === "applicant"}
              focused={personOpen}
              onSent={(link) => {
                ask.reset();
                closePerson([{ ...plainMessage, sent: { link } }]);
              }}
              onDecline={() => {
                closePerson([]);
              }}
            />
          </li>
        ) : null}
        {canAskPerson && !personShown && !ask.isError ? <li>{personLink}</li> : null}
      </ol>
      <form onSubmit={submit} className="flex flex-col gap-2 border-t border-line px-3 pt-3 pb-2">
        {document && !ready && !read.isPending ? (
          <ContextLine
            label={t("file.inContext", { name: document.name })}
            removeLabel={t("file.removeContext")}
            onRemove={() => {
              onDocument(null);
            }}
          />
        ) : null}
        {read.isPending || ready ? (
          <FileChip
            name={ready?.name ?? read.variables?.name ?? ""}
            detail={
              ready
                ? [
                    t("file.chars", { count: numberFormat(locale).format(ready.chars) }),
                    ready.truncated ? t("file.truncated") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : t("file.reading")
            }
            busy={read.isPending}
            removeLabel={t("file.remove")}
            onRemove={() => {
              setReady(null);
            }}
          />
        ) : null}
        {fileError ? (
          <p role="alert" className="px-1 text-xs text-fg-danger">
            {fileError}
          </p>
        ) : null}
        <div className="flex items-end gap-2">
          <input
            ref={picker}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={pick}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-xl text-fg-muted"
            aria-label={t("attach")}
            disabled={read.isPending}
            onClick={() => {
              picker.current?.click();
            }}
          >
            <Paperclip aria-hidden="true" />
          </Button>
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
            disabled={read.isPending || (draft.trim() === "" && !ready)}
          >
            <SendHorizontal aria-hidden="true" />
          </Button>
        </div>
        <p className="px-1 text-[0.6875rem] text-fg-muted">{t("hint")}</p>
      </form>
    </div>
  );
}
