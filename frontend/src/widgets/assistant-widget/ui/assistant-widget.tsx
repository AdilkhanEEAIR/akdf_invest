"use client";

import { MessageCircle, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AssistantChat, type ChatMessage } from "@/features/assistant-chat";
import { duration, ease, exitDuration } from "@/shared/lib";
import { Button } from "@/shared/ui";

export function AssistantWidget() {
  const t = useTranslations("widgets.assistant-widget");
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  return (
    <div className="fixed right-4 bottom-4 z-[1100] flex flex-col items-end gap-3">
      <AnimatePresence>
        {open ? (
          <motion.section
            role="dialog"
            aria-label={t("title")}
            className="flex h-[min(32rem,calc(100vh-7rem))] w-[min(24rem,calc(100vw-2rem))] origin-bottom-right flex-col gap-3 rounded-2xl border-2 border-line-card bg-surface p-4 shadow-lg"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{
              opacity: 0,
              scale: 0.98,
              transition: { duration: exitDuration(duration.base) },
            }}
            transition={{ duration: duration.base, ease: ease.out }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-full bg-brand text-fg-on-brand">
                  <MessageCircle aria-hidden="true" className="size-4" />
                </span>
                <h2 className="font-semibold text-fg">{t("title")}</h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("close")}
                onClick={() => {
                  setOpen(false);
                }}
              >
                <X aria-hidden="true" className="size-5" />
              </Button>
            </div>
            <p className="rounded-lg bg-sunken px-3 py-2 text-xs text-fg-muted">
              {t("disclaimer")}
            </p>
            <AssistantChat messages={messages} onMessages={setMessages} />
          </motion.section>
        ) : null}
      </AnimatePresence>
      <button
        type="button"
        aria-label={open ? t("close") : t("open")}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
        className="grid size-14 place-items-center rounded-full bg-brand text-fg-on-brand shadow-lg transition-[background-color,scale] duration-(--duration-fast) ease-out hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand active:scale-[0.97] motion-reduce:active:scale-100"
      >
        {open ? (
          <X aria-hidden="true" className="size-6" />
        ) : (
          <MessageCircle aria-hidden="true" className="size-6" />
        )}
      </button>
    </div>
  );
}
