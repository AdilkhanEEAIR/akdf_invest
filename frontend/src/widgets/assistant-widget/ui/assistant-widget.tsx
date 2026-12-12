"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AssistantChat, type ChatMessage } from "@/features/assistant-chat";
import { Button } from "@/shared/ui";

export function AssistantWidget() {
  const t = useTranslations("widgets.assistant-widget");
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  return (
    <div className="fixed right-4 bottom-4 z-[1100] flex flex-col items-end gap-2">
      {open ? (
        <section
          role="dialog"
          aria-label={t("title")}
          className="bg-background flex h-[28rem] w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 rounded-lg border p-3 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">{t("title")}</h2>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t("close")}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">{t("disclaimer")}</p>
          <AssistantChat messages={messages} onMessages={setMessages} />
        </section>
      ) : null}
      {open ? null : (
        <Button
          type="button"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t("open")}
        </Button>
      )}
    </div>
  );
}
