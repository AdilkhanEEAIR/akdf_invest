"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import {
  calendarKeys,
  createSubscription,
  removeSubscription,
  useSubscription,
} from "@/entities/calendar-event";
import { dateTimeFormat } from "@/shared/lib";
import { Button, FormError, Input, Sheet, Skeleton, useErrorMessage } from "@/shared/ui";

export function SubscribeButton({ role }: { role: "analyst" | "board" }) {
  const t = useTranslations("features.calendar-subscribe");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const field = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const subscription = useSubscription(open);
  const refresh = () => {
    setCopied(false);
    void queryClient.invalidateQueries({ queryKey: calendarKeys.subscription() });
  };
  const create = useMutation({
    mutationFn: () => createSubscription(locale),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: removeSubscription,
    onSuccess: () => {
      create.reset();
      refresh();
    },
  });
  const link = create.data;
  const active = subscription.data?.active ?? false;
  const error = create.error ?? remove.error ?? subscription.error;
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      field.current?.select();
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        <CalendarPlus aria-hidden="true" />
        {t("open")}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            create.reset();
            remove.reset();
            setCopied(false);
          }
        }}
        title={t("title")}
        description={t("description")}
        closeLabel={t("close")}
      >
        <div className="flex flex-col gap-5 text-sm text-fg">
          <ul className="flex list-disc flex-col gap-1.5 pl-5">
            <li>{t(role === "analyst" ? "insideAnalyst" : "insideBoard")}</li>
            <li>{t("noNames")}</li>
            <li>{t("secret")}</li>
          </ul>
          {subscription.isPending ? <Skeleton className="h-10 w-full" /> : null}
          {link ? (
            <div className="flex flex-col gap-2.5 rounded-xl bg-sunken p-4">
              <p className="font-semibold">{t("once")}</p>
              <Input
                ref={field}
                readOnly
                aria-label={t("link")}
                value={link}
                className="font-mono text-xs"
                onFocus={(event) => {
                  event.target.select();
                }}
              />
              <Button
                type="button"
                className="self-start"
                onClick={() => {
                  void copy(link);
                }}
              >
                {t(copied ? "copied" : "copy")}
              </Button>
              <p className="text-fg-muted">{t("howTo")}</p>
            </div>
          ) : null}
          {!link && active && subscription.data?.created_at ? (
            <p>
              {t("activeSince", {
                date: dateTimeFormat(locale, { dateStyle: "long" }).format(
                  new Date(subscription.data.created_at),
                ),
              })}
            </p>
          ) : null}
          <FormError message={error ? errorMessage(error) : undefined} />
          {subscription.data ? (
            <div className="flex flex-wrap gap-2">
              {link ? null : (
                <Button
                  type="button"
                  variant={active ? "outline" : "default"}
                  loading={create.isPending}
                  onClick={() => {
                    create.mutate();
                  }}
                >
                  {t(active ? "replace" : "create")}
                </Button>
              )}
              {active ? (
                <Button
                  type="button"
                  variant="ghost"
                  loading={remove.isPending}
                  onClick={() => {
                    remove.mutate();
                  }}
                >
                  {t("remove")}
                </Button>
              ) : null}
            </div>
          ) : null}
          {!link && active ? <p className="text-fg-muted">{t("replaceHint")}</p> : null}
        </div>
      </Sheet>
    </>
  );
}
