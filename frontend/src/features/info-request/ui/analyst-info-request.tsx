"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Application } from "@/entities/application";
import {
  cancelInfoRequest,
  createInfoRequest,
  InfoRequestList,
  useInfoRequests,
} from "@/entities/info-request";
import {
  Button,
  ConfirmButton,
  FormError,
  FormField,
  Input,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { refreshAfterInfoRequest } from "../model/refresh";

export function AnalystInfoRequest({ application }: { application: Application }) {
  const t = useTranslations("features.info-request");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const requests = useInfoRequests(application.id);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [dueDate, setDueDate] = useState("");
  const refresh = () => {
    refreshAfterInfoRequest(queryClient, application.id);
  };
  const creation = useMutation({
    mutationFn: () =>
      createInfoRequest(application.id, {
        message: message.trim(),
        ...(dueDate ? { due_at: `${dueDate}T23:59:59Z` } : {}),
      }),
    onSuccess: () => {
      toast.show({ title: tToast("requestSent"), tone: "success" });
      setOpen(false);
      setMessage("");
      setDueDate("");
      refresh();
    },
  });
  const pending = requests.data?.find((request) => request.status === "open");
  const cancellation = useMutation({
    mutationFn: (requestId: string) => cancelInfoRequest(application.id, requestId),
    onSuccess: refresh,
  });
  const error = creation.error ?? cancellation.error;
  const canAsk = !pending && application.status === "in_review";
  const hasRequests = (requests.data?.length ?? 0) > 0;

  if (!pending && !canAsk && !open && !hasRequests && !error) {
    return null;
  }

  return (
    <section aria-labelledby="info-requests-title" className="flex flex-col gap-3">
      <h2 id="info-requests-title" className="font-semibold">
        {t("title")}
      </h2>
      <FormError message={error ? errorMessage(error) : undefined} />
      {pending ? (
        <div className="flex flex-col gap-2 rounded-lg border border-highlight/60 bg-warning-soft p-3 text-sm">
          <p>
            <span className="font-medium">{t("open")}: </span>
            {pending.message}
          </p>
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
      ) : null}
      {canAsk && !open ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t("ask")}
        </Button>
      ) : null}
      {open ? (
        <form
          className="flex flex-col gap-3 rounded-lg border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (message.trim()) {
              creation.mutate();
            }
          }}
        >
          <FormField id="info-request-message" label={t("message")}>
            <Textarea
              id="info-request-message"
              rows={3}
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
          <div className="flex gap-2">
            <Button type="submit" disabled={creation.isPending || !message.trim()}>
              {t("send")}
            </Button>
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
        </form>
      ) : null}
      {requests.data && requests.data.length > 0 ? (
        <InfoRequestList requests={requests.data} />
      ) : null}
    </section>
  );
}
