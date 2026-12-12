"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { Button, ErrorState, FormError, LoadingState, useErrorMessage } from "@/shared/ui";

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
      className="flex flex-col gap-2 rounded-lg border p-4"
      aria-labelledby={`${inputId}-title`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${inputId}-title`} className="font-medium">
          {tKinds(kind)}
          {required ? <span className="text-destructive"> *</span> : null}
        </h3>
        <span className="text-xs text-muted-foreground">
          {t("rules", { formats: rule.accept.replaceAll(".", "").toUpperCase(), size: rule.maxMb })}
        </span>
      </div>
      {documents.length > 0 ? (
        <DocumentList
          documents={documents}
          showKind={false}
          action={(document) => (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={removal.isPending}
              onClick={() => {
                removal.mutate(document.id);
              }}
            >
              {t("delete")}
            </Button>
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
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full bg-primary"
            style={{ width: `${String(Math.round(progress * 100))}%` }}
          />
        </div>
      )}
      <FormError message={error ? errorMessage(error) : undefined} />
      {full ? null : (
        <label htmlFor={inputId} className="flex flex-col gap-1 text-sm">
          <span className="sr-only">{t("choose", { kind: tKinds(kind) })}</span>
          <input
            id={inputId}
            type="file"
            accept={rule.accept}
            disabled={upload.isPending}
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) {
                upload.mutate(file);
              }
            }}
          />
        </label>
      )}
    </section>
  );
}
