"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { apiKeyKeys, revokeApiKey, useApiKeys, type ApiKey } from "@/entities/api-key";
import { cn, dateTimeFormat, dayFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FormError,
  Mark,
  Panel,
  QueryState,
  tileClass,
  useErrorMessage,
  useToast,
  type MarkTone,
} from "@/shared/ui";
import { IssueKeyButton } from "./issue-key-button";

const tones: Record<ApiKey["state"], MarkTone> = {
  active: "good",
  expired: "none",
  revoked: "none",
};

function KeyRow({ item }: { item: ApiKey }) {
  const t = useTranslations("features.api-key-manage");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const revoke = useMutation({
    mutationFn: () => revokeApiKey(item.id),
    onSuccess: () => {
      setAsking(false);
      toast.show({ title: t("revoked", { name: item.name }), tone: "success" });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: apiKeyKeys.all });
    },
  });

  return (
    <li
      className={cn(
        tileClass,
        "flex flex-col gap-4 p-5 @min-[44rem]:flex-row @min-[44rem]:items-center @min-[44rem]:justify-between",
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <h3 className="font-semibold break-words text-fg">{item.name}</h3>
          <Mark tone={tones[item.state]}>{t(`states.${item.state}`)}</Mark>
        </div>
        <p className="text-sm text-fg-muted">
          <span className="font-mono">{item.prefix}…</span>{" "}
          {t("validUntil", { date: day(item.expires_on) })}
          {item.created_by ? `, ${t("issuedBy", { name: item.created_by })}` : null}
        </p>
        <p className="text-sm text-fg-muted">
          {item.last_used_at
            ? t("lastUsed", { date: moment.format(new Date(item.last_used_at)) })
            : t("neverUsed")}
        </p>
      </div>
      {item.state === "active" ? (
        <>
          <Button
            type="button"
            variant="outline"
            className="self-start @min-[44rem]:self-center"
            aria-label={t("revokeFor", { name: item.name })}
            onClick={() => {
              setAsking(true);
            }}
          >
            {t("revoke")}
          </Button>
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            tone="danger"
            title={t("confirm.title", { name: item.name })}
            description={t("confirm.text")}
            confirmLabel={t("revoke")}
            cancelLabel={tConfirm("cancel")}
            pending={revoke.isPending}
            onConfirm={() => {
              revoke.mutate();
            }}
          >
            <FormError message={revoke.error ? errorMessage(revoke.error) : undefined} />
          </ConfirmDialog>
        </>
      ) : null}
    </li>
  );
}

export function ApiKeys() {
  const t = useTranslations("features.api-key-manage");
  const keys = useApiKeys();

  return (
    <Panel id="api-keys" title={t("title")} description={t("lead")} actions={<IssueKeyButton />}>
      <QueryState query={keys} rows={2}>
        {(items) => {
          const active = items.filter((item) => item.state === "active");
          const past = items.filter((item) => item.state !== "active");
          return (
            <div className="flex flex-col gap-3">
              {active.length > 0 ? (
                <ul className="flex flex-col gap-3">
                  {active.map((item) => (
                    <KeyRow key={item.id} item={item} />
                  ))}
                </ul>
              ) : (
                <p className="text-fg-muted">{t("empty")}</p>
              )}
              {past.length > 0 ? (
                <details className="text-sm">
                  <summary className="w-fit cursor-pointer rounded-sm py-1 font-semibold text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand">
                    {t("past", { count: past.length })}
                  </summary>
                  <ul className="flex flex-col gap-3 pt-3">
                    {past.map((item) => (
                      <KeyRow key={item.id} item={item} />
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          );
        }}
      </QueryState>
    </Panel>
  );
}
