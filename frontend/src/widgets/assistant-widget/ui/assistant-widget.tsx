"use client";

import { useIsMutating } from "@tanstack/react-query";
import { MessageCircleMore, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  ASSISTANT_MUTATION_KEY,
  AssistantChat,
  assistantOpener,
  closeAssistant,
  openAssistant,
  useAssistantOpen,
  type Attachment,
  type ChatMessage,
} from "@/features/assistant-chat";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Button } from "@/shared/ui";

export function AssistantWidget() {
  const t = useTranslations("widgets.assistant-widget");
  const open = useAssistantOpen();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [document, setDocument] = useState<Attachment | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  const typing = useIsMutating({ mutationKey: ASSISTANT_MUTATION_KEY }) > 0;

  useEffect(() => {
    if (open) {
      opened.current = true;
    } else if (opened.current) {
      opened.current = false;
      (assistantOpener() ?? launcher.current)?.focus();
    }
  }, [open]);

  useEffect(() => closeAssistant, []);

  return (
    <div className="fixed right-4 bottom-4 z-[1100] flex flex-col items-end">
      <AnimatePresence initial={false} mode="popLayout">
        {open ? (
          <motion.section
            key="panel"
            role="dialog"
            aria-labelledby="assistant-title"
            className="flex h-[min(35rem,calc(100dvh-2rem))] w-[min(25rem,calc(100vw-2rem))] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-(--elevation-lg)"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{
              opacity: 0,
              scale: 0.98,
              transition: { duration: exitDuration(duration.base) },
            }}
            transition={{ duration: duration.base, ease: ease.out }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                closeAssistant();
              }
            }}
          >
            <header className="flex items-center gap-3 border-b border-line px-4 py-3">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-brand"
              >
                <MessageCircleMore aria-hidden="true" className="size-5 text-fg-on-brand" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="assistant-title" className="leading-tight font-semibold text-fg">
                  {t("title")}
                </h2>
                <p className="text-xs text-fg-muted">{typing ? t("typing") : t("subtitle")}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("close")}
                onClick={() => {
                  closeAssistant();
                }}
              >
                <X aria-hidden="true" className="size-5" />
              </Button>
            </header>
            <AssistantChat
              messages={messages}
              onMessages={setMessages}
              document={document}
              onDocument={setDocument}
            />
          </motion.section>
        ) : (
          <motion.button
            key="launcher"
            ref={launcher}
            type="button"
            aria-label={t("open")}
            aria-expanded={false}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: exitDuration(duration.fast) } }}
            transition={{ duration: duration.base, ease: ease.out }}
            onClick={() => {
              openAssistant();
            }}
            className="grid size-14 place-items-center rounded-full bg-brand group-has-data-cabinet/app:hidden text-fg-on-brand shadow-lg transition-colors duration-(--duration-fast) ease-out hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
          >
            <MessageCircleMore aria-hidden="true" className="size-6" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
