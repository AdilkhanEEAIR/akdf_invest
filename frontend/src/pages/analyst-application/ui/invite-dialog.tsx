"use client";

import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { inviteCompany } from "@/entities/application";
import { dateTimeFormat } from "@/shared/lib";
import { ConfirmDialog, FormError, Input, useErrorMessage } from "@/shared/ui";

interface InviteDialogProps {
  applicationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InviteDialog({ applicationId, open, onOpenChange }: InviteDialogProps) {
  const t = useTranslations("pages.analyst-application.invite");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const [copied, setCopied] = useState(false);
  const issue = useMutation({ mutationFn: () => inviteCompany(applicationId) });
  const link = issue.data;

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          issue.reset();
          setCopied(false);
        }
        onOpenChange(next);
      }}
      title={t("title")}
      description={
        link
          ? t("expires", {
              date: dateTimeFormat(locale, { dateStyle: "long" }).format(new Date(link.expires_at)),
            })
          : t("description")
      }
      confirmLabel={link ? t(copied ? "copied" : "copy") : t("create")}
      cancelLabel={t("close")}
      pending={issue.isPending}
      onConfirm={() => {
        if (link) {
          void navigator.clipboard.writeText(link.invite_url).then(() => {
            setCopied(true);
          });
        } else {
          issue.mutate();
        }
      }}
    >
      {link ? (
        <Input
          readOnly
          aria-label={t("title")}
          value={link.invite_url}
          className="font-mono text-xs"
          onFocus={(event) => {
            event.target.select();
          }}
        />
      ) : (
        <FormError message={issue.error ? errorMessage(issue.error) : undefined} />
      )}
    </ConfirmDialog>
  );
}
