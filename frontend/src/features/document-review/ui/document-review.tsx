"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, FileQuestion, FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { applicationKeys, type Application } from "@/entities/application";
import {
  acceptDocumentItem,
  documentKeys,
  downloadUrl,
  formatSize,
  isFileOpen,
  ItemStatusBadge,
  requirementGroups,
  returnDocumentItems,
  ScanMark,
  useDocumentItems,
  WorkbookCheckView,
  type DocumentItem,
} from "@/entities/document";
import { infoRequestKeys } from "@/entities/info-request";
import { isApiError } from "@/shared/api";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  Button,
  ConfirmButton,
  EmptyState,
  ErrorState,
  fieldA11yProps,
  FormError,
  FormField,
  LoadingState,
  ProgressRing,
  riseStyle,
  surfaceClass,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export const MIN_NOTE_LENGTH = 5;

const tiles: Record<DocumentItem["status"], string> = {
  requested: "bg-sunken text-fg-muted",
  received: "bg-info-soft text-fg-info",
  accepted: "bg-success-soft text-fg-success",
  returned: "bg-warning-soft text-fg-warning",
};

function VersionLink({
  version,
  label,
}: {
  version: DocumentItem["versions"][number];
  label: string;
}) {
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "medium" });
  const content = (
    <>
      <span className="min-w-0 break-all">{version.original_filename}</span>
      <span className="shrink-0 text-xs text-fg-muted">
        {label} · {date.format(new Date(version.created_at))} ·{" "}
        {formatSize(version.size_bytes, locale)}
      </span>
    </>
  );
  if (!isFileOpen(version)) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-fg">{content}</p>
        <ScanMark document={version} />
      </div>
    );
  }
  return (
    <a
      href={downloadUrl(version.id)}
      className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
    >
      <Download aria-hidden="true" className="size-4 shrink-0" />
      {content}
    </a>
  );
}

function labelKey(hasFile: boolean, marked: boolean) {
  if (hasFile) {
    return marked ? "unmarkLabel" : "returnLabel";
  }
  return marked ? "unrequestLabel" : "requestLabel";
}

export function DocumentReview({ application }: { application: Application }) {
  const t = useTranslations("features.document-review");
  const tDocument = useTranslations("entities.document");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const checklist = useDocumentItems(application.id);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: documentKeys.items(application.id) });
    void queryClient.invalidateQueries({ queryKey: applicationKeys.tasks() });
  };
  const accepting = useMutation({
    mutationFn: (item: DocumentItem) => {
      const latest = item.versions[0];
      return acceptDocumentItem(item.id, latest?.id ?? "");
    },
    onSuccess: () => {
      toast.show({ title: t("accepted"), tone: "success" });
      refresh();
    },
  });
  const returning = useMutation({
    mutationFn: () =>
      returnDocumentItems(
        application.id,
        Object.entries(notes).map(([id, note]) => ({ id, note: note.trim() })),
        message.trim() || null,
      ),
    onSuccess: () => {
      toast.show({ title: t("returned"), tone: "success" });
      setNotes({});
      setMessage("");
      refresh();
      void queryClient.invalidateQueries({ queryKey: applicationKeys.detail(application.id) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.stages(application.id) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.history(application.id) });
      void queryClient.invalidateQueries({ queryKey: infoRequestKeys.list(application.id) });
    },
  });

  if (checklist.isPending) {
    return <LoadingState rows={6} />;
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
  if (checklist.data.items.length === 0) {
    return <EmptyState title={t("empty")} />;
  }
  const editable = application.status === "in_review";
  const selected = Object.keys(notes);
  const notesReady = Object.values(notes).every((note) => note.trim().length >= MIN_NOTE_LENGTH);
  const { accepted, required } = checklist.data.ready;
  const error = accepting.error ?? returning.error;
  const outdated = isApiError(error) && error.code === "document.version_outdated";
  const unscanned = checklist.data.items.some((item) =>
    item.versions.some((version) => version.scan_status === "off"),
  );
  const nameOf = (id: string) =>
    checklist.data.items.find((item) => item.id === id)?.requirement.name ?? "";

  return (
    <div className="flex flex-col gap-6">
      <div className={cn(surfaceClass, "flex items-center gap-5 p-5 @min-[40rem]:p-6")}>
        <ProgressRing value={accepted} total={required} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p id="documents-ready" className="text-lg font-semibold text-fg">
            {t("ready", { accepted, required })}
          </p>
          <div
            role="progressbar"
            aria-labelledby="documents-ready"
            aria-valuemin={0}
            aria-valuemax={required}
            aria-valuenow={accepted}
            className="h-2 overflow-hidden rounded-full bg-sunken"
          >
            <div
              className="path-fill h-full rounded-full bg-data-success"
              style={{ width: `${String(required === 0 ? 0 : (accepted / required) * 100)}%` }}
            />
          </div>
          {editable ? null : (
            <p className="text-sm text-fg-muted">
              {application.status === "info_requested" ? t("waitingAnswer") : t("readOnly")}
            </p>
          )}
        </div>
      </div>
      {unscanned ? <p className="text-sm text-fg-muted">{t("scanOff")}</p> : null}
      {requirementGroups.map((group) => {
        const items = checklist.data.items.filter((item) => item.requirement.group_code === group);
        if (items.length === 0) {
          return null;
        }
        return (
          <section key={group} aria-labelledby={`group-${group}`} className="flex flex-col gap-3">
            <h3 id={`group-${group}`} className="pt-2 text-lg font-semibold text-fg">
              {tDocument(`groups.${group}`)}
            </h3>
            <ul className="grid gap-3 @min-[64rem]:grid-cols-2">
              {items.map((item, position) => {
                const [latest, ...older] = item.versions;
                const marked = item.id in notes;
                const noteId = `return-note-${item.id}`;
                const noteError =
                  marked && (notes[item.id] ?? "").trim().length < MIN_NOTE_LENGTH
                    ? t("noteHint", { min: MIN_NOTE_LENGTH })
                    : undefined;
                return (
                  <li
                    key={item.id}
                    style={riseStyle(position)}
                    className={cn(
                      surfaceClass,
                      "rise flex flex-col gap-3 p-5",
                      marked && "border-line-brand",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <span
                          aria-hidden="true"
                          className={cn(
                            "grid size-11 shrink-0 place-items-center rounded-xl",
                            tiles[item.status],
                          )}
                        >
                          {latest ? (
                            <FileText className="size-5" />
                          ) : (
                            <FileQuestion className="size-5" />
                          )}
                        </span>
                        <div className="flex min-w-0 flex-col gap-1">
                          <span className="font-semibold break-words text-fg">
                            {item.requirement.name}
                          </span>
                          <span className="text-xs text-fg-muted">
                            {tDocument(`requiredFor.${item.requirement.required_for}`)} ·{" "}
                            {item.requirement.extensions.map((ext) => ext.toUpperCase()).join(", ")}
                          </span>
                        </div>
                      </div>
                      <ItemStatusBadge status={item.status} />
                    </div>
                    {latest ? (
                      <VersionLink
                        version={latest}
                        label={t("version", { number: latest.version_no ?? 1 })}
                      />
                    ) : (
                      <p className="text-sm text-fg-muted">{t("noFile")}</p>
                    )}
                    {latest?.check ? <WorkbookCheckView check={latest.check} /> : null}
                    {item.status === "returned" && item.note ? (
                      <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg">
                        {t("noteShown", { note: item.note })}
                      </p>
                    ) : null}
                    {older.length > 0 ? (
                      <details className="text-sm">
                        <summary className="cursor-pointer text-fg-muted">
                          {t("history", { count: older.length })}
                        </summary>
                        <ul className="mt-2 flex flex-col gap-1.5">
                          {older.map((version) => (
                            <li key={version.id}>
                              <VersionLink
                                version={version}
                                label={t("version", { number: version.version_no ?? 1 })}
                              />
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                    {editable && item.status !== "accepted" ? (
                      <div className="flex flex-wrap gap-2">
                        {latest && isFileOpen(latest) ? (
                          <Button
                            size="sm"
                            loading={accepting.isPending && accepting.variables.id === item.id}
                            aria-label={t("acceptLabel", { name: item.requirement.name })}
                            onClick={() => {
                              accepting.mutate(item);
                            }}
                          >
                            {t("accept")}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={t(labelKey(latest !== undefined, marked), {
                            name: item.requirement.name,
                          })}
                          onClick={() => {
                            setNotes(
                              marked
                                ? Object.fromEntries(
                                    Object.entries(notes).filter(([id]) => id !== item.id),
                                  )
                                : { ...notes, [item.id]: "" },
                            );
                          }}
                        >
                          {latest
                            ? t(marked ? "unmark" : "return")
                            : t(marked ? "unrequest" : "request")}
                        </Button>
                      </div>
                    ) : null}
                    {marked ? (
                      <FormField id={noteId} label={t("note")} error={noteError}>
                        <Textarea
                          {...fieldA11yProps(noteId, noteError)}
                          rows={2}
                          maxLength={1000}
                          value={notes[item.id] ?? ""}
                          onChange={(event) => {
                            setNotes({ ...notes, [item.id]: event.target.value });
                          }}
                        />
                      </FormField>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {selected.length > 0 ? (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border-2 border-line-card bg-surface p-4 shadow-lg">
          <ConfirmButton
            pending={returning.isPending}
            disabled={!notesReady}
            title={t("sendTitle")}
            description={t("sendDescription")}
            confirmLabel={t("sendConfirm")}
            onConfirm={() => {
              returning.mutate();
            }}
            details={
              <div className="flex flex-col gap-3">
                <ul className="flex flex-col gap-1 rounded-xl bg-sunken p-3 text-sm text-fg">
                  {Object.entries(notes).map(([id, note]) => (
                    <li key={id}>
                      {nameOf(id)}: {note.trim()}
                    </li>
                  ))}
                </ul>
                <FormField id="return-message" label={t("message")}>
                  <Textarea
                    id="return-message"
                    rows={2}
                    maxLength={2000}
                    value={message}
                    onChange={(event) => {
                      setMessage(event.target.value);
                    }}
                  />
                </FormField>
              </div>
            }
          >
            {t("send", { count: selected.length })}
          </ConfirmButton>
          {notesReady ? null : <p className="text-sm text-fg-muted">{t("fillNotes")}</p>}
        </div>
      ) : null}
      {error ? (
        <div className="flex flex-wrap items-center gap-3">
          <FormError message={errorMessage(error)} />
          {outdated ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                accepting.reset();
                refresh();
              }}
            >
              {t("reload")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
