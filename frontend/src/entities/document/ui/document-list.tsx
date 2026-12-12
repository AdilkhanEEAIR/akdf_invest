"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { downloadUrl } from "../api/document-api";
import type { Document } from "../model/schema";

const statusTones = {
  pending: "bg-sky-100 text-sky-900",
  extracted: "bg-emerald-100 text-emerald-900",
  failed: "bg-red-100 text-red-900",
} as const;

export function formatSize(bytes: number, locale: string): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return bytes >= 1024 * 1024
    ? `${number.format(bytes / (1024 * 1024))} MB`
    : `${number.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

interface DocumentListProps {
  documents: Document[];
  showKind?: boolean;
  action?: (document: Document) => ReactNode;
}

export function DocumentList({ documents, showKind = true, action }: DocumentListProps) {
  const t = useTranslations("entities.document");
  const locale = useLocale();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <ul className="flex flex-col gap-2">
      {documents.map((document) => (
        <li
          key={document.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <div className="flex flex-col gap-0.5">
            <a
              href={downloadUrl(document.id)}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {document.original_filename}
            </a>
            <span className="text-xs text-muted-foreground">
              {showKind ? `${t(`kinds.${document.kind}`)} · ` : ""}
              {formatSize(document.size_bytes, locale)} ·{" "}
              {date.format(new Date(document.created_at))}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {document.text_status === "not_applicable" ? null : (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs",
                  statusTones[document.text_status],
                )}
              >
                {document.text_status === "failed" && document.text_error === "no_text_layer"
                  ? t("text.no_text_layer")
                  : t(`text.${document.text_status}`)}
              </span>
            )}
            {action?.(document)}
          </div>
        </li>
      ))}
    </ul>
  );
}
