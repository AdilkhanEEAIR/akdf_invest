"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  notificationKeys,
  useNotifications,
  type Notification,
  type NotificationType,
} from "@/entities/notification";
import { useCurrentSession } from "@/entities/session";
import { useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { Button } from "@/shared/ui";
import { notificationHref } from "../lib/link";

const typeKeys = {
  "application.submitted": "submitted",
  "application.ready_for_review": "ready_for_review",
  "application.info_requested": "info_requested",
  "application.info_answered": "info_answered",
  "application.info_request_cancelled": "info_request_cancelled",
  "application.sent_to_committee": "sent_to_committee",
  "application.approved": "approved",
  "application.rejected": "rejected",
  "application.withdrawn": "withdrawn",
  "application.deadline_approaching": "deadline_approaching",
} as const satisfies Record<NotificationType, string>;

export function NotificationsBell() {
  const t = useTranslations("widgets.notifications-bell");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useCurrentSession();
  const user = session.data?.user ?? null;
  const notifications = useNotifications(user !== null);
  const [open, setOpen] = useState(false);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: notificationKeys.latest() });
  };
  const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });
  const time = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

  if (!user) {
    return null;
  }
  const unread = notifications.data?.unread_total ?? 0;
  const items = notifications.data?.items ?? [];
  const text = (item: Notification) => {
    const number = item.params.number;
    return t(`types.${typeKeys[item.type]}`, { number: typeof number === "string" ? number : "" });
  };
  const openItem = (item: Notification) => {
    if (!item.is_read) {
      readOne.mutate(item.id);
    }
    setOpen(false);
    const href = notificationHref(user.role, item.application_id);
    if (href) {
      router.push(href);
    }
  };

  return (
    <div className="relative">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-label={t("label", { count: unread })}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 ? (
          <span className="rounded-full bg-destructive px-1.5 text-xs text-white">{unread}</span>
        ) : null}
      </Button>
      {open ? (
        <div className="absolute right-0 z-20 mt-2 flex w-80 flex-col gap-2 rounded-lg border bg-popover p-3 shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">{t("title")}</p>
            {unread > 0 ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  readAll.mutate();
                }}
              >
                {t("readAll")}
              </Button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : null}
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={cn(
                    "w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent",
                    item.is_read ? "text-muted-foreground" : "font-medium",
                  )}
                  onClick={() => {
                    openItem(item);
                  }}
                >
                  {text(item)}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {time.format(new Date(item.created_at))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
