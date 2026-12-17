"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  deleteDocument,
  documentKeys,
  DocumentList,
  documentKinds,
  kindRules,
  uploadDocument,
  useDocuments,
  type Document,
  type DocumentKind,
} from "@/entities/document";
import { ConfirmButton, ErrorState, FormError, LoadingState, useErrorMessage } from "@/shared/ui";
import { cn } from "@/shared/lib";

interface DocumentUploaderProps {
  applicationId: string;
  requiredKinds?: readonly DocumentKind[];
}

export function DocumentUploader({ applicationId, requiredKinds = [] }: DocumentUploaderProps) {
  const documents = useDocuments(applicationId);

  if (documents.isPending) {
    return <LoadingState rows={4} />;
  }
  if (documents.isError) {
    return (
      <ErrorState
        error={documents.error}
        onRetry={() => {
          void documents.refetch();
        }}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {documentKinds.map((kind) => (
        <KindSlot
          key={kind}
          applicationId={applicationId}
          kind={kind}
          required={requiredKinds.includes(kind)}
          documents={documents.data.filter((document) => document.kind === kind)}
        />
      ))}
    </div>
  );
}

interface KindSlotProps {
  applicationId: string;
  kind: DocumentKind;
  required: boolean;
  documents: Document[];
}

function KindSlot({ applicationId, kind, required, documents }: KindSlotProps) {
  const t = useTranslations("features.document-upload");
  const tKinds = useTranslations("entities.document.kinds");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const rule = kindRules[kind];
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: documentKeys.list(applicationId) });
  };
  const upload = useMutation({
    mutationFn: (file: File) => uploadDocument(applicationId, kind, file, setProgress),
    onSettled: () => {
      setProgress(null);
      refresh();
    },
  });
  const removal = useMutation({ mutationFn: deleteDocument, onSuccess: refresh });
  const inputId = `upload-${kind}`;
  const full = documents.length >= rule.maxFiles;
  const error = upload.error ?? removal.error;

  return (
    <section
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
      aria-labelledby={`${inputId}-title`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${inputId}-title`} className="font-semibold text-fg">
          {tKinds(kind)}
          {required ? <span className="text-fg-danger"> *</span> : null}
        </h3>
        <span className="text-xs text-fg-muted">
          {t("rules", { formats: rule.accept.replaceAll(".", "").toUpperCase(), size: rule.maxMb })}
        </span>
      </div>
      {documents.length > 0 ? (
        <DocumentList
          documents={documents}
          showKind={false}
          action={(document) => (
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
          )}
        />
      ) : null}
      {progress === null ? null : (
        <div
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="h-1.5 overflow-hidden rounded-full bg-page"
        >
          <div
            className="h-full origin-left rounded-full bg-brand transition-transform duration-(--duration-fast) ease-out"
            style={{ transform: `scaleX(${String(progress)})` }}
          />
        </div>
      )}
      <FormError message={error ? errorMessage(error) : undefined} />
      {full ? null : (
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
            "rounded-xl border-2 border-dashed transition-colors duration-(--duration-fast) ease-out",
            dragging
              ? "border-line-brand bg-brand-subtle"
              : "border-line-field bg-page hover:border-line-brand-soft",
          )}
        >
          <input
            id={inputId}
            type="file"
            accept={rule.accept}
            disabled={upload.isPending}
            aria-label={t("choose", { kind: tKinds(kind) })}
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
            className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl px-4 py-5 text-center text-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-line-brand peer-disabled:cursor-progress"
          >
            <Upload aria-hidden="true" className="size-5 text-fg-brand" />
            <span className="text-fg">
              <span className="font-semibold text-fg-brand">{t("dropAction")}</span>{" "}
              {dragging ? t("dropRelease") : t("dropHint")}
            </span>
          </label>
        </div>
      )}
    </section>
  );
}
