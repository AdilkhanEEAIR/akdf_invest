"use client";

import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { readMeetingNotes } from "@/entities/contact";
import { isApiError } from "@/shared/api";
import { Button, FormError, TextareaField, useErrorMessage } from "@/shared/ui";
import { NOTES_MAX, NOTES_MIN, type NotesDraft } from "../model/notes";
import { NotesReview } from "./notes-review";

interface NotesStepProps {
  applicationId: string;
  happenedOn: string;
  hasText: boolean;
  onBack: () => void;
  onApply: (draft: NotesDraft) => void;
}

export function NotesStep({ applicationId, happenedOn, hasText, onBack, onApply }: NotesStepProps) {
  const t = useTranslations("features.contact-log.notes");
  const errorMessage = useErrorMessage();
  const [text, setText] = useState("");
  const [short, setShort] = useState(false);
  const reading = useMutation({
    mutationFn: () => readMeetingNotes(applicationId, { text, happened_on: happenedOn }),
  });

  const reviewing = reading.data !== undefined;
  useEffect(() => {
    if (!reviewing) {
      document.getElementById("contact-notes")?.focus();
    }
  }, [reviewing]);

  if (reading.data) {
    return (
      <NotesReview
        notes={reading.data}
        hasText={hasText}
        onBack={() => {
          reading.reset();
        }}
        onApply={onApply}
      />
    );
  }
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const enough = text.trim().length >= NOTES_MIN;
        setShort(!enough);
        if (enough) {
          reading.mutate();
        } else {
          document.getElementById("contact-notes")?.focus();
        }
      }}
    >
      <FormError
        message={
          reading.error
            ? isApiError(reading.error) && reading.error.code === "ai.unavailable"
              ? t("failed")
              : errorMessage(reading.error)
            : undefined
        }
      />
      <TextareaField
        id="contact-notes"
        label={t("label")}
        hint={t("hint")}
        rows={14}
        maxLength={NOTES_MAX}
        value={text}
        readOnly={reading.isPending}
        error={short ? t("short", { min: NOTES_MIN }) : undefined}
        onValue={setText}
      />
      <p className="-mt-3 text-xs text-fg-muted tabular-nums">
        {t("count", { count: text.length, max: NOTES_MAX })}
      </p>
      <div className="flex flex-col gap-2">
        <Button type="submit" loading={reading.isPending}>
          {t("read")}
        </Button>
        <Button type="button" variant="ghost" disabled={reading.isPending} onClick={onBack}>
          {t("back")}
        </Button>
      </div>
    </form>
  );
}
