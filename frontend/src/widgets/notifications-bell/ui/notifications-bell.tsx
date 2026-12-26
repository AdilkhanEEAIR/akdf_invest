"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { Popover } from "radix-ui";
import { useState } from "react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  notificationKeys,
  useNotifications,
  type Notification,
  type NotificationType,
} from "@/entities/notification";
import { useQuarterName } from "@/entities/portfolio-project";
import { useCurrentSession } from "@/entities/session";
import { useRouter } from "@/shared/i18n";
import { cn, duration, ease, exitDuration, dateTimeFormat } from "@/shared/lib";
import { Button, NoNotificationsArt } from "@/shared/ui";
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
  "application.stage_due_soon": "stage_due_soon",
  "application.stage_overdue": "stage_overdue",
  "application.returned": "returned",
  "question.answered": "question_answered",
  "obligation.due_soon": "obligation_due_soon",
  "obligation.overdue": "obligation_overdue",
  "obligation.submitted": "obligation_submitted",
  "obligation.returned": "obligation_returned",
  "contract.approval_requested": "contract_requested",
  "contract.returned": "contract_returned",
  "contract.approved": "contract_approved",
  "tranche.requested": "tranche_requested",
  "tranche.approved": "tranche_approved",
  "tranche.rejected": "tranche_rejected",
  "tranche.paid": "tranche_paid",
  "project_report.due": "project_report_due",
  "project_report.overdue": "project_report_overdue",
  "project_report.submitted": "project_report_submitted",
  "project_report.accepted": "project_report_accepted",
  "project_report.returned": "project_report_returned",
  "expert.requested": "expert_requested",
  "expert.submitted": "expert_submitted",
  "meeting.planned": "meeting_planned",
  "meeting.cancelled": "meeting_cancelled",
  "assignment.given": "assignment_given",
  "assignment.done": "assignment_done",
  "assignment.accepted": "assignment_accepted",
  "assignment.returned": "assignment_returned",
  "assignment.cancelled": "assignment_cancelled",
  "assignment.overdue": "assignment_overdue",
  "substitution.set": "substitution_set",
  "letter.registered": "letter_registered",
  "letter.approval_requested": "letter_requested",
  "letter.returned": "letter_returned",
  "letter.approved": "letter_approved",
} as const satisfies Record<NotificationType, string>;

export function NotificationsBell() {
  const t = useTranslations("widgets.notifications-bell");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useCurrentSession();
  const user = session.data?.second_step_required ? null : (session.data?.user ?? null);
  const notifications = useNotifications(user !== null);
  const [open, setOpen] = useState(false);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: notificationKeys.latest() });
  };
  const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh });
  const quarter = useQuarterName();
  const time = dateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

  if (!user) {
    return null;
  }
  const unread = notifications.data?.unread_total ?? 0;
  const items = notifications.data?.items ?? [];
  const text = (item: Notification) => {
    const param = (key: string) => {
      const value = item.params[key];
      return typeof value === "string" ? value : "";
    };
    const title = param("title");
    const words = t(`types.${typeKeys[item.type]}`, {
      number: param("number"),
      title: item.type.startsWith("project_report.") ? quarter(title) : title,
    });
    const absent = param("instead_of");
    return absent ? t("instead", { text: words, name: absent }) : words;
  };
  const openItem = (item: Notification) => {
    if (!item.is_read) {
      readOne.mutate(item.id);
    }
    setOpen(false);
    const href = notificationHref(user.role, item.application_id, item.type, item.params);
    if (href) {
      router.push(href);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={t("label", { count: unread })}
        >
          <Bell aria-hidden="true" className="size-5" />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1 min-w-5 rounded-full bg-highlight px-1 text-[0.6875rem] leading-5 font-semibold text-fg-on-highlight tabular-nums"
            >
              {unread}
            </span>
          ) : null}
        </Button>
      </Popover.Trigger>
      <AnimatePresence>
        {open ? (
          <Popover.Portal forceMount>
            <Popover.Content forceMount asChild align="end" sideOffset={8}>
              <motion.div
                className="z-[1300] flex w-[min(22rem,calc(100vw-2rem))] origin-(--radix-popover-content-transform-origin) flex-col gap-2 rounded-xl border-2 border-line-card bg-surface p-3 shadow-lg outline-none"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{
                  opacity: 0,
                  scale: 0.98,
                  transition: { duration: exitDuration(duration.base) },
                }}
                transition={{ duration: duration.base, ease: ease.out }}
              >
                <div className="flex items-center justify-between px-1">
                  <p className="text-sm font-semibold text-fg">{t("title")}</p>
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
                  <div className="flex flex-col items-center gap-2 py-4 text-center">
                    <NoNotificationsArt className="w-28" />
                    <p className="text-sm text-fg-muted">{t("empty")}</p>
                  </div>
                ) : null}
                <ul className="flex max-h-96 flex-col gap-0.5 overflow-y-auto">
                  {items.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={cn(
                          "flex w-full gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-(--duration-fast) hover:bg-brand-subtle focus-visible:outline-2 focus-visible:outline-line-brand",
                          item.is_read ? "text-fg-muted" : "font-medium text-fg",
                        )}
                        onClick={() => {
                          openItem(item);
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "mt-1.5 size-2 shrink-0 rounded-full",
                            item.is_read ? "bg-transparent" : "bg-brand",
                          )}
                        />
                        <span className="flex flex-col">
                          {text(item)}
                          <span className="text-xs font-normal text-fg-muted">
                            {time.format(new Date(item.created_at))}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        ) : null}
      </AnimatePresence>
    </Popover.Root>
  );
}
