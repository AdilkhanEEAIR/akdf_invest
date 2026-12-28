"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { InfoRequestList, respondToInfoRequest, useInfoRequests } from "@/entities/info-request";
import { dateTimeFormat, submitOnEnter } from "@/shared/lib";
import {
  Button,
  fieldA11yProps,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { refreshAfterInfoRequest } from "../model/refresh";

export const INFO_RESPONSE_ID = "info-response";

export function ApplicantInfoResponse({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.info-request");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const tEnter = useTranslations("shared.validation");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const requests = useInfoRequests(applicationId);
  const [answer, setAnswer] = useState("");
  const [fieldAway, setFieldAway] = useState(false);
  const pending = requests.data?.find((request) => request.status === "open");
  const pendingId = pending?.id;
  const response = useMutation({
    mutationFn: (requestId: string) =>
      respondToInfoRequest(applicationId, requestId, answer.trim()),
    onSuccess: () => {
      toast.show({ title: tToast("answerSent"), tone: "success", icon: Send });
      setAnswer("");
      refreshAfterInfoRequest(queryClient, applicationId);
    },
  });
  const date = dateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });

  useEffect(() => {
    if (pendingId && window.location.hash === `#${INFO_RESPONSE_ID}`) {
      document.getElementById(INFO_RESPONSE_ID)?.focus();
    }
  }, [pendingId]);

  useEffect(() => {
    const field = pendingId ? document.getElementById(INFO_RESPONSE_ID) : null;
    if (!field || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      setFieldAway(entries.some((entry) => !entry.isIntersecting));
    });
    observer.observe(field);
    return () => {
      observer.disconnect();
    };
  }, [pendingId]);

  if (!pending) {
    return null;
  }
  return (
    <>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (answer.trim() && !response.isPending) {
            response.mutate(pending.id);
          }
        }}
      >
        <p className="font-medium break-words whitespace-pre-line text-fg">{pending.message}</p>
        {pending.due_at ? (
          <p className="text-sm font-medium text-fg-warning">
            {t("dueBy", { date: date.format(new Date(pending.due_at)) })}
          </p>
        ) : null}
        <FormField id={INFO_RESPONSE_ID} label={t("answerLabel")} hint={tEnter("enterSends")}>
          <Textarea
            {...fieldA11yProps(INFO_RESPONSE_ID, undefined, true)}
            rows={4}
            maxLength={4000}
            value={answer}
            className="scroll-mt-52"
            onKeyDown={submitOnEnter}
            onChange={(event) => {
              setAnswer(event.target.value);
            }}
          />
        </FormField>
        <FormError message={response.error ? errorMessage(response.error) : undefined} />
        <Button
          type="submit"
          className="@min-[40rem]:self-start @min-[78rem]:self-stretch"
          disabled={response.isPending || !answer.trim()}
        >
          {t("sendAnswer")}
        </Button>
      </form>
      {fieldAway ? (
        <div
          data-bottom-bar
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface p-3 @min-[48rem]:hidden"
        >
          <Button asChild className="w-full">
            <a href={`#${INFO_RESPONSE_ID}`}>{t("toAnswer")}</a>
          </Button>
        </div>
      ) : null}
    </>
  );
}

export function ClosedInfoRequests({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.info-request");
  const requests = useInfoRequests(applicationId);
  const closed = requests.data?.filter((request) => request.status !== "open") ?? [];

  if (closed.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="closed-requests-title" className="flex flex-col gap-3">
      <h2 id="closed-requests-title" className="text-lg font-semibold text-fg">
        {t("closedTitle")}
      </h2>
      <InfoRequestList requests={closed} />
    </section>
  );
}
