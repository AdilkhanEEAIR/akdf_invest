"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { dateTimeFormat, numberFormat } from "@/shared/lib";
import { Mark } from "@/shared/ui";
import { downloadUrl } from "../api/document-api";
import type { Document } from "../model/schema";
import { isFileOpen, ScanMark } from "./scan-mark";

const statusTones = {
  pending: "info",
  extracted: "good",
  failed: "bad",
} as const;

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(dot + 1, dot + 5).toUpperCase() : "FILE";
}

export function formatSize(bytes: number, locale: string): string {
  const number = numberFormat(locale, { maximumFractionDigits: 1 });
  return bytes >= 1024 * 1024
    ? `${number.format(bytes / (1024 * 1024))} MB`
    : `${number.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

interface DocumentListProps {
  documents: Document[];
  action?: (document: Document) => ReactNode;
}

export function DocumentList({ documents, action }: DocumentListProps) {
  const t = useTranslations("entities.document");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <ul className="flex flex-col gap-2">
      {documents.map((document) => (
        <li
          key={document.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-page p-3 text-sm shadow-well transition-colors duration-(--duration-fast) hover:border-line-field"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="w-10 shrink-0 text-xs font-semibold text-fg-muted">
              {extensionOf(document.original_filename)}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              {isFileOpen(document) ? (
                <a
                  href={downloadUrl(document.id)}
                  className="font-semibold break-all text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
                >
                  {document.original_filename}
                </a>
              ) : (
                <span className="font-semibold break-all text-fg">
                  {document.original_filename}
                </span>
              )}
              <span className="text-xs text-fg-muted">
                {t("version", { number: document.version_no ?? 1 })} ·{" "}
                {formatSize(document.size_bytes, locale)} ·{" "}
                {date.format(new Date(document.created_at))}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {document.text_status === "not_applicable" || !isFileOpen(document) ? null : (
              <Mark tone={statusTones[document.text_status]}>
                {document.text_status === "failed" && document.text_error === "no_text_layer"
                  ? t("text.no_text_layer")
                  : t(`text.${document.text_status}`)}
              </Mark>
            )}
            {action?.(document)}
          </div>
          <ScanMark document={document} />
        </li>
      ))}
    </ul>
  );
}
