"use client";

import { useMutation } from "@tanstack/react-query";
import { Check, Copy, KeyRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { createResetLink } from "@/entities/user";
import { dateTimeFormat } from "@/shared/lib";
import { Button, ConfirmButton, FormError, Input, useErrorMessage } from "@/shared/ui";

export function ResetLinkButton({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations("features.user-manage");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [copied, setCopied] = useState(false);
  const issue = useMutation({
    mutationFn: () => createResetLink(userId),
    onSuccess: () => {
      setCopied(false);
    },
  });
  const link = issue.data;

  return (
    <div className="flex w-full flex-col gap-2">
      <ConfirmButton
        variant="ghost"
        size="sm"
        className="self-start"
        ariaLabel={t("resetLinkFor", { name })}
        pending={issue.isPending}
        title={t("resetConfirm.title", { name })}
        description={t("resetConfirm.description")}
        confirmLabel={t("resetConfirm.action")}
        onConfirm={() => {
          issue.mutate();
        }}
      >
        <KeyRound aria-hidden="true" />
        {t("resetLink")}
      </ConfirmButton>
      <FormError message={issue.error ? errorMessage(issue.error) : undefined} />
      {link ? (
        <div className="flex flex-col gap-1.5 rounded-xl bg-sunken p-3">
          <div className="flex items-center gap-2">
            <Input
              readOnly
              aria-label={t("resetLinkFor", { name })}
              value={link.reset_url}
              className="h-9 flex-1 font-mono text-xs"
              onFocus={(event) => {
                event.target.select();
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard.writeText(link.reset_url).then(() => {
                  setCopied(true);
                });
              }}
            >
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? t("copied") : t("copy")}
            </Button>
          </div>
          <p className="text-xs text-fg-muted">
            {t("resetLinkExpires", {
              time: dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
                new Date(link.expires_at),
              ),
            })}
          </p>
        </div>
      ) : null}
    </div>
  );
}
