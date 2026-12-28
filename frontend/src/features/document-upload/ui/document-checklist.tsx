"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  deleteDocument,
  documentKeys,
  DocumentList,
  ItemStatusBadge,
  maxMegabytes,
  MAX_VERSIONS,
  requiredFor,
  uploadDocument,
  useDocumentItems,
  type DocumentItem,
} from "@/entities/document";
import { cn } from "@/shared/lib";
import {
  ConfirmButton,
  ErrorState,
  FormError,
  LoadingState,
  Meter,
  noticeClass,
  StateGlyph,
  tileClass,
  useErrorMessage,
} from "@/shared/ui";

interface DocumentChecklistProps {
  applicationId: string;
  editable: boolean;
}

export function DocumentChecklist({ applicationId, editable }: DocumentChecklistProps) {
  const checklist = useDocumentItems(applicationId);

  if (checklist.isPending) {
    return <LoadingState rows={4} />;
  }
  if (checklist.isError) {
    return (
      <ErrorState
        error={checklist.error}
        onRetry={() => {
          void checklist.refetch();
        }}
      />
    );
  }
  return (
    <Checklist applicationId={applicationId} items={checklist.data.items} editable={editable} />
  );
}

function needsApplicant(item: DocumentItem): boolean {
  return item.status === "returned" || item.status === "requested";
}

interface ChecklistProps extends DocumentChecklistProps {
  items: DocumentItem[];
}

function Checklist({ applicationId, items, editable }: ChecklistProps) {
  const t = useTranslations("features.document-upload");
  const [first] = useState(() => new Set(items.filter(needsApplicant).map((item) => item.id)));
  const shown = items.filter(
    (item) => editable || item.requirement.required_for !== "optional" || item.versions.length > 0,
  );
  const accepted = shown.filter((item) => item.status === "accepted");
  const waiting = shown.filter((item) => item.status !== "accepted");
  const ordered = [
    ...waiting.filter((item) => first.has(item.id)),
    ...waiting.filter((item) => !first.has(item.id)),
  ];
  const slot = (item: DocumentItem) => (
    <ItemSlot key={item.id} applicationId={applicationId} item={item} editable={editable} />
  );

  return (
    <div className="@container flex flex-col gap-8">
      {requiredFor.map((stage) => {
        const group = ordered.filter((item) => item.requirement.required_for === stage);
        if (group.length === 0) {
          return null;
        }
        return (
          <section
            key={stage}
            aria-labelledby={`documents-${stage}`}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <h3 id={`documents-${stage}`} className="font-serif text-lg font-semibold text-fg">
                {t(`stages.${stage}.title`)}
              </h3>
              {editable ? (
                <p className="text-sm text-fg-muted">{t(`stages.${stage}.lead`)}</p>
              ) : null}
              {!editable && stage === "committee" ? (
                <p className="text-sm text-fg-muted">{t("committeeLocked")}</p>
              ) : null}
            </div>
            <div data-row="2" className="card-grid grid gap-4">
              {group.map(slot)}
            </div>
          </section>
        );
      })}
      {accepted.length > 0 ? (
        <details open={!editable} className="group/accepted">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg py-1 font-semibold text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand [&::-webkit-details-marker]:hidden">
            <StateGlyph tone="good" state="done" className="size-6" />
            {t("accepted", { count: accepted.length })}
            <ChevronDown
              aria-hidden="true"
              className="size-4 text-fg-muted transition-transform duration-(--duration-fast) group-open/accepted:rotate-180"
            />
          </summary>
          <div data-row="2" className="card-grid mt-4 grid gap-4">
            {accepted.map(slot)}
          </div>
        </details>
      ) : null}
    </div>
  );
}

interface ItemSlotProps {
  applicationId: string;
  item: DocumentItem;
  editable: boolean;
}

function ItemSlot({ applicationId, item, editable }: ItemSlotProps) {
  const t = useTranslations("features.document-upload");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const { requirement, versions } = item;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: documentKeys.items(applicationId) });
  };
  const upload = useMutation({
    mutationFn: (file: File) => uploadDocument(applicationId, item.id, file, setProgress),
    onSettled: () => {
      setProgress(null);
      refresh();
    },
  });
  const removal = useMutation({ mutationFn: deleteDocument, onSuccess: refresh });
  const inputId = `upload-${requirement.code}`;
  const full = versions.length >= MAX_VERSIONS;
  const error = upload.error ?? removal.error;

  return (
    <article
      className={cn(tileClass, "flex min-w-0 flex-col gap-4 p-5")}
      aria-labelledby={`${inputId}-title`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h4 id={`${inputId}-title`} className="font-semibold break-words text-fg">
            {requirement.name}
          </h4>
          <p className="text-xs text-fg-muted">
            {t("rules", {
              formats: requirement.extensions
                .map((extension) => extension.toUpperCase())
                .join(", "),
              size: maxMegabytes(requirement.kind),
            })}
            {requirement.hint ? ` · ${requirement.hint}` : ""}
          </p>
        </div>
        <ItemStatusBadge status={item.status} />
      </div>
      {item.status === "returned" && item.note ? (
        <p className={cn(noticeClass, "flex items-start gap-2.5 px-3 py-2.5 text-sm")}>
          <StateGlyph tone="warning" state="attention" />
          {t("note", { note: item.note })}
        </p>
      ) : null}
      {versions.length > 0 ? (
        <DocumentList
          documents={versions}
          {...(editable
            ? {
                action: (document) => (
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    tone="danger"
                    pending={removal.isPending}
                    title={t("deleteConfirm.title", { name: document.original_filename })}
                    description={t("deleteConfirm.description")}
                    confirmLabel={t("deleteConfirm.action")}
                    onConfirm={() => {
                      removal.mutate(document.id);
                    }}
                  >
                    {t("delete")}
                  </ConfirmButton>
                ),
              }
            : {})}
        />
      ) : null}
      {progress === null ? null : (
        <Meter
          value={progress}
          label={t("progress")}
          bounds={{ now: Math.round(progress * 100), max: 100 }}
          timeMs={240}
        />
      )}
      <FormError message={error ? errorMessage(error) : undefined} />
      {editable && full ? <p className="text-sm text-fg-muted">{t("full")}</p> : null}
      {editable && !full ? (
        <div
          data-dragging={dragging || undefined}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => {
            setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file && !upload.isPending) {
              upload.mutate(file);
            }
          }}
          className={cn(
            "mt-auto rounded-xl border-2 border-dashed transition-colors duration-(--duration-fast) ease-out",
            dragging
              ? "border-line-brand bg-brand-subtle"
              : "border-line-field bg-page hover:border-line-brand-soft",
          )}
        >
          <input
            id={inputId}
            type="file"
            accept={requirement.extensions.map((extension) => `.${extension}`).join(",")}
            disabled={upload.isPending}
            aria-label={t("choose", { kind: requirement.name })}
            className="peer sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) {
                upload.mutate(file);
              }
            }}
          />
          <label
            htmlFor={inputId}
            className="flex min-h-11 cursor-pointer flex-wrap items-center justify-center gap-2 rounded-xl px-4 py-3 text-center text-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-line-brand peer-disabled:cursor-progress"
          >
            <Upload aria-hidden="true" className="size-5 shrink-0 text-fg-brand" />
            <span className="text-fg">
              <span className="font-semibold text-fg-brand">
                {versions.length > 0 ? t("newVersion") : t("dropAction")}
              </span>{" "}
              {dragging ? t("dropRelease") : t("dropHint")}
            </span>
          </label>
        </div>
      ) : null}
    </article>
  );
}
