"use client";

import { MessageCircleQuestion } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { Application } from "@/entities/application";
import {
  cancelInfoRequest,
  createInfoRequest,
  InfoRequestList,
  useInfoRequests,
} from "@/entities/info-request";
import { dateTimeFormat } from "@/shared/lib";
import {
  Button,
  ConfirmButton,
  FormError,
  FormField,
  Input,
  Panel,
  Sheet,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { refreshAfterInfoRequest } from "../model/refresh";

interface InfoRequestSheetProps {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InfoRequestSheet({ application, open, onOpenChange }: InfoRequestSheetProps) {
  const t = useTranslations("features.info-request");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [dueDate, setDueDate] = useState("");
  const creation = useMutation({
    mutationFn: () =>
      createInfoRequest(application.id, {
        message: message.trim(),
        ...(dueDate ? { due_at: `${dueDate}T23:59:59Z` } : {}),
      }),
    onSuccess: () => {
      toast.show({ title: tToast("requestSent"), tone: "success" });
      onOpenChange(false);
      setMessage("");
      setDueDate("");
      refreshAfterInfoRequest(queryClient, application.id);
    },
  });

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("ask")}
      description={t("askHint")}
      closeLabel={t("close")}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (message.trim()) {
            creation.mutate();
          }
        }}
      >
        <FormError message={creation.error ? errorMessage(creation.error) : undefined} />
        <FormField id="info-request-message" label={t("message")}>
          <Textarea
            id="info-request-message"
            rows={5}
            maxLength={4000}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
            }}
          />
        </FormField>
        <FormField id="info-request-due" label={t("due")}>
          <Input
            id="info-request-due"
            type="date"
            value={dueDate}
            onChange={(event) => {
              setDueDate(event.target.value);
            }}
          />
        </FormField>
        <Button type="submit" disabled={creation.isPending || !message.trim()}>
          {t("send")}
        </Button>
      </form>
    </Sheet>
  );
}

export function PendingInfoRequest({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.info-request");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const requests = useInfoRequests(applicationId);
  const pending = requests.data?.find((request) => request.status === "open");
  const cancellation = useMutation({
    mutationFn: (requestId: string) => cancelInfoRequest(applicationId, requestId),
    onSuccess: () => {
      refreshAfterInfoRequest(queryClient, applicationId);
    },
  });
  const date = dateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });

  if (!pending) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-warning-soft p-3 text-sm">
      <p className="font-semibold text-fg-warning">
        {pending.due_at
          ? t("waitingUntil", { date: date.format(new Date(pending.due_at)) })
          : t("waiting")}
      </p>
      <p className="line-clamp-4 break-words text-fg">{pending.message}</p>
      <FormError message={cancellation.error ? errorMessage(cancellation.error) : undefined} />
      <ConfirmButton
        variant="outline"
        size="sm"
        className="self-start"
        pending={cancellation.isPending}
        title={t("cancelConfirm.title")}
        description={t("cancelConfirm.description")}
        confirmLabel={t("cancelConfirm.action")}
        onConfirm={() => {
          cancellation.mutate(pending.id);
        }}
      >
        {t("cancel")}
      </ConfirmButton>
    </div>
  );
}

export function InfoRequestHistory({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.info-request");
  const requests = useInfoRequests(applicationId);

  if (!requests.data || requests.data.length === 0) {
    return null;
  }
  return (
    <Panel
      id="info-requests-title"
      title={t("title")}
      icon={MessageCircleQuestion}
      count={requests.data.length}
    >
      <InfoRequestList requests={requests.data} />
    </Panel>
  );
}
