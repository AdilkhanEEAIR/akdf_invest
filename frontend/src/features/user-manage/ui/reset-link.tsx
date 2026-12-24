"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { createResetLink } from "@/entities/user";
import { dateTimeFormat } from "@/shared/lib";
import { ConfirmDialog, FormError, Input, useErrorMessage } from "@/shared/ui";

interface ResetLinkDialogProps {
  userId: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ResetLinkDialog({ userId, name, open, onOpenChange }: ResetLinkDialogProps) {
  const t = useTranslations("features.user-manage");
  const tConfirm = useTranslations("shared.confirm");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [copied, setCopied] = useState(false);
  const issue = useMutation({ mutationFn: () => createResetLink(userId) });
  const link = issue.data;
  const close = (next: boolean) => {
    if (!next) {
      issue.reset();
      setCopied(false);
    }
    onOpenChange(next);
  };

  if (link) {
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={close}
        title={t("resetLinkFor", { name })}
        description={t("resetLinkExpires", {
          time: dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
            new Date(link.expires_at),
          ),
        })}
        confirmLabel={copied ? t("copied") : t("copy")}
        cancelLabel={t("closeLink")}
        onConfirm={() => {
          void navigator.clipboard.writeText(link.reset_url).then(() => {
            setCopied(true);
          });
        }}
      >
        <Input
          readOnly
          aria-label={t("resetLinkFor", { name })}
          value={link.reset_url}
          className="font-mono text-xs"
          onFocus={(event) => {
            event.target.select();
          }}
        />
      </ConfirmDialog>
    );
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={close}
      title={t("resetConfirm.title", { name })}
      description={t("resetConfirm.description")}
      confirmLabel={t("resetConfirm.action")}
      cancelLabel={tConfirm("cancel")}
      pending={issue.isPending}
      onConfirm={() => {
        issue.mutate();
      }}
    >
      <FormError message={issue.error ? errorMessage(issue.error) : undefined} />
    </ConfirmDialog>
  );
}
