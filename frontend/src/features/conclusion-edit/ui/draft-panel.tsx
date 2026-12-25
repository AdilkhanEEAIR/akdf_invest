"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Fragment } from "react";
import {
  conclusionKeys,
  draftFields,
  isDraftBusy,
  requestConclusionDraft,
  useConclusionDraft,
  type DraftContent,
  type DraftField,
} from "@/entities/conclusion";
import { Button, FormError, Spinner, useErrorMessage } from "@/shared/ui";
import { numbersOf, splitNumbers } from "../model/draft-text";

export function useDraftRequest(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => requestConclusionDraft(applicationId),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: conclusionKeys.draft(applicationId) }),
  });
}

function DraftLine({ text, numbers }: { text: string; numbers: string[] }) {
  const t = useTranslations("features.conclusion-edit.draft");
  return splitNumbers(text, numbers).map((part, index) =>
    part.unknown ? (
      <mark
        key={index}
        className="rounded-sm bg-warning-soft px-0.5 font-medium text-fg-warning underline decoration-dotted underline-offset-4"
      >
        {part.text}
        <span className="sr-only"> {t("noSource")}</span>
      </mark>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}

function DraftSection({ content, field }: { content: DraftContent; field: DraftField }) {
  const tView = useTranslations("entities.conclusion");
  const value = content[field];
  const numbers = numbersOf(content, field);
  if (value.length === 0) {
    return null;
  }
  return (
    <div className="grid gap-x-5 gap-y-1 @min-[48rem]:grid-cols-[9rem_minmax(0,1fr)]">
      <dt className="text-sm font-semibold text-fg">{tView(field)}</dt>
      <dd className="min-w-0 text-sm break-words text-fg">
        {typeof value === "string" ? (
          <DraftLine text={value} numbers={numbers} />
        ) : (
          <ul className="flex list-disc flex-col gap-1 pl-4 marker:text-fg-muted">
            {value.map((point) => (
              <li key={point}>
                <DraftLine text={point} numbers={numbers} />
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}

interface DraftPanelProps {
  applicationId: string;
  open: boolean;
  inserted: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (content: DraftContent) => void;
}

export function DraftPanel({
  applicationId,
  open,
  inserted,
  onOpenChange,
  onInsert,
}: DraftPanelProps) {
  const t = useTranslations("features.conclusion-edit.draft");
  const errorMessage = useErrorMessage();
  const view = useConclusionDraft(applicationId);
  const request = useDraftRequest(applicationId);
  const start = () => {
    onOpenChange(true);
    request.mutate();
  };

  if (!view.data) {
    return null;
  }
  const { available, draft } = view.data;
  const busy = request.isPending || isDraftBusy(view.data);
  const content = draft?.content ?? null;
  const error = request.error ? (
    <FormError message={errorMessage(request.error)} />
  ) : draft?.status === "failed" && !busy ? (
    <p role="alert" className="text-sm text-fg-danger">
      {t("failed")}
    </p>
  ) : null;

  if (busy) {
    return (
      <p
        role="status"
        className="flex items-center gap-3 rounded-xl bg-sunken p-4 text-sm text-fg-muted"
      >
        <Spinner />
        {t("busy")}
      </p>
    );
  }
  if (content === null) {
    return (
      <div className="flex flex-col items-start gap-2 rounded-xl bg-sunken p-4">
        <p className="text-sm text-fg-muted">{t(available ? "offer" : "unavailable")}</p>
        {error}
        <Button
          type="button"
          variant="outline"
          className="w-full @min-[48rem]:w-auto"
          disabled={!available}
          onClick={start}
        >
          {t(draft?.status === "failed" ? "retry" : "start")}
        </Button>
      </div>
    );
  }
  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-sunken px-4 py-2 text-sm text-fg-muted">
        <p role="status">{t(inserted ? "inserted" : "ready")}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onOpenChange(true);
          }}
        >
          {t("show")}
        </Button>
      </div>
    );
  }
  const unknown = content.unverified.length;
  return (
    <section aria-labelledby="draft-title" className="flex flex-col gap-4 rounded-xl bg-sunken p-4">
      <div className="flex flex-col gap-1">
        <h3 id="draft-title" className="font-semibold text-fg">
          {t("title")}
        </h3>
        <p className="text-sm text-fg-muted">
          {[t("lead"), ...content.missing.map((part) => t(`missing.${part}`))].join(" ")}
        </p>
        {draft?.is_stale ? <p className="text-sm text-fg-warning">{t("stale")}</p> : null}
      </div>
      <dl className="flex flex-col gap-4">
        {draftFields.map((field) => (
          <DraftSection key={field} content={content} field={field} />
        ))}
      </dl>
      {unknown > 0 ? (
        <p className="text-sm font-medium text-fg-warning">{t("unknown", { count: unknown })}</p>
      ) : null}
      {error}
      <div className="flex flex-col gap-2 @min-[48rem]:flex-row @min-[48rem]:items-center">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            onInsert(content);
          }}
        >
          {t("insert")}
        </Button>
        <Button type="button" variant="ghost" disabled={!available} onClick={start}>
          {t("again")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            onOpenChange(false);
          }}
        >
          {t("hide")}
        </Button>
      </div>
    </section>
  );
}
