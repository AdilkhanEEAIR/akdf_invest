"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { Application } from "@/entities/application";
import { InfoRequestList, respondToInfoRequest, useInfoRequests } from "@/entities/info-request";
import { Button, FormError, FormField, Textarea, useErrorMessage, useToast } from "@/shared/ui";
import { refreshAfterInfoRequest } from "../model/refresh";
import { dateTimeFormat } from "@/shared/lib";

export function ApplicantInfoResponse({ application }: { application: Application }) {
  const t = useTranslations("features.info-request");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const requests = useInfoRequests(application.id);
  const [answer, setAnswer] = useState("");
  const pending = requests.data?.find((request) => request.status === "open");
  const response = useMutation({
    mutationFn: (requestId: string) =>
      respondToInfoRequest(application.id, requestId, answer.trim()),
    onSuccess: () => {
      toast.show({ title: tToast("answerSent"), tone: "success" });
      setAnswer("");
      refreshAfterInfoRequest(queryClient, application.id);
    },
  });
  const date = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const closed = requests.data?.filter((request) => request.status !== "open") ?? [];

  return (
    <>
      {pending ? (
        <form
          className="flex flex-col gap-3 rounded-lg border border-highlight/60 bg-warning-soft p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim()) {
              response.mutate(pending.id);
            }
          }}
        >
          <h2 className="font-semibold text-fg-warning">{t("questionTitle")}</h2>
          <p className="text-sm whitespace-pre-line">{pending.message}</p>
          {pending.due_at ? (
            <p className="text-xs text-fg-muted">
              {t("dueBy", { date: date.format(new Date(pending.due_at)) })}
            </p>
          ) : null}
          <FormField id="info-response" label={t("answerLabel")}>
            <Textarea
              id="info-response"
              rows={4}
              maxLength={4000}
              value={answer}
              onChange={(event) => {
                setAnswer(event.target.value);
              }}
            />
          </FormField>
          <FormError message={response.error ? errorMessage(response.error) : undefined} />
          <Button
            type="submit"
            className="self-start"
            disabled={response.isPending || !answer.trim()}
          >
            {t("sendAnswer")}
          </Button>
        </form>
      ) : null}
      {closed.length > 0 ? (
        <section aria-labelledby="closed-requests-title" className="flex flex-col gap-3">
          <h2 id="closed-requests-title" className="text-lg font-semibold">
            {t("title")}
          </h2>
          <InfoRequestList requests={closed} />
        </section>
      ) : null}
    </>
  );
}
