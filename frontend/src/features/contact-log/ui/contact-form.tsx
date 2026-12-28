"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  addContact,
  contactKinds,
  updateContact,
  type Contact,
  type ContactKind,
} from "@/entities/contact";
import {
  Button,
  fieldA11yProps,
  Form,
  FormError,
  FormField,
  Input,
  NativeSelect,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import {
  draftOf,
  inputOf,
  localDay,
  localMinute,
  PARTICIPANTS_MAX,
  SUMMARY_MAX,
  validateDraft,
  type ContactDraft,
  type DraftErrors,
} from "../model/draft";
import { refreshAfterContact } from "../model/refresh";
import { NotesStep } from "./notes-step";

interface ContactFormProps {
  applicationId: string;
  contact: Contact | null;
  onSaved: () => void;
}

const fieldIds = {
  happenedAt: "contact-time",
  participants: "contact-people",
  summary: "contact-summary",
  nextStepDue: "contact-due",
} as const satisfies Record<keyof DraftErrors, string>;
const checkedFields = ["happenedAt", "participants", "summary", "nextStepDue"] as const;

function isKind(value: string): value is ContactKind {
  return contactKinds.some((kind) => kind === value);
}

export function ContactForm({ applicationId, contact, onSaved }: ContactFormProps) {
  const t = useTranslations("features.contact-log");
  const tToast = useTranslations("shared.toast");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [opened] = useState(() => new Date());
  const [draft, setDraft] = useState<ContactDraft>(() => draftOf(contact, opened));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [readingNotes, setReadingNotes] = useState(false);
  const returning = useRef(false);
  useEffect(() => {
    if (returning.current && !readingNotes) {
      document.getElementById("contact-kind")?.focus();
    }
    returning.current = readingNotes;
  }, [readingNotes]);
  const saving = useMutation({
    mutationFn: () => {
      const input = inputOf(draft, contact);
      return contact ? updateContact(contact.id, input) : addContact(applicationId, input);
    },
    onSuccess: () => {
      toast.show({ title: tToast(contact ? "saved" : "contactAdded"), tone: "success" });
      refreshAfterContact(queryClient, applicationId);
      onSaved();
    },
  });
  const change = (patch: Partial<ContactDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const errorOf = (field: keyof DraftErrors) => {
    const code = errors[field];
    return code
      ? t(`errors.${code}`, { max: field === "summary" ? SUMMARY_MAX : PARTICIPANTS_MAX })
      : undefined;
  };

  if (readingNotes) {
    return (
      <NotesStep
        applicationId={applicationId}
        happenedOn={draft.happenedAt.slice(0, 10) || localDay(opened)}
        hasText={[draft.participants, draft.summary, draft.nextStep].some((value) => value.trim())}
        onBack={() => {
          setReadingNotes(false);
        }}
        onApply={(found) => {
          const filled = {
            ...draft,
            ...found,
            kind: draft.kind === "call" ? "meeting" : draft.kind,
          };
          const { participants, summary } = validateDraft(filled, new Date());
          setErrors({
            ...(participants === "long" ? { participants } : {}),
            ...(summary === "long" ? { summary } : {}),
          });
          setDraft(filled);
          setReadingNotes(false);
        }}
      />
    );
  }

  return (
    <Form
      own
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const found = validateDraft(draft, new Date());
        setErrors(found);
        const first = checkedFields.find((field) => found[field]);
        if (first) {
          document.getElementById(fieldIds[first])?.focus();
        } else {
          saving.mutate();
        }
      }}
    >
      <FormError message={saving.error ? errorMessage(saving.error) : undefined} />
      {contact ? null : (
        <p className="text-sm text-fg-muted">
          {t("notes.offer")}{" "}
          <button
            type="button"
            className="rounded-sm font-medium text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
            onClick={() => {
              setReadingNotes(true);
            }}
          >
            {t("notes.open")}
          </button>
        </p>
      )}
      <FormField id="contact-kind" label={t("kind")}>
        <NativeSelect
          id="contact-kind"
          value={draft.kind}
          onChange={(event) => {
            if (isKind(event.target.value)) {
              change({ kind: event.target.value });
            }
          }}
        >
          {contactKinds.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kinds.${kind}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id="contact-time" label={t("happenedAt")} error={errorOf("happenedAt")}>
        <Input
          {...fieldA11yProps("contact-time", errorOf("happenedAt"))}
          type="datetime-local"
          max={localMinute(opened)}
          value={draft.happenedAt}
          onChange={(event) => {
            change({ happenedAt: event.target.value });
          }}
        />
      </FormField>
      <FormField
        id="contact-people"
        label={t("participants")}
        hint={t("participantsHint")}
        error={errorOf("participants")}
      >
        <Input
          {...fieldA11yProps("contact-people", errorOf("participants"), true)}
          maxLength={PARTICIPANTS_MAX}
          value={draft.participants}
          onChange={(event) => {
            change({ participants: event.target.value });
          }}
        />
      </FormField>
      <FormField id="contact-summary" label={t("summary")} error={errorOf("summary")}>
        <Textarea
          {...fieldA11yProps("contact-summary", errorOf("summary"))}
          rows={5}
          maxLength={SUMMARY_MAX}
          value={draft.summary}
          onChange={(event) => {
            change({ summary: event.target.value });
          }}
        />
      </FormField>
      <FormField id="contact-step" label={t("nextStep")} hint={t("nextStepHint")}>
        <Input
          {...fieldA11yProps("contact-step", undefined, true)}
          maxLength={300}
          value={draft.nextStep}
          onChange={(event) => {
            change({ nextStep: event.target.value });
          }}
        />
      </FormField>
      {draft.nextStep.trim() ? (
        <FormField id="contact-due" label={t("nextStepDue")} error={errorOf("nextStepDue")}>
          <Input
            {...fieldA11yProps("contact-due", errorOf("nextStepDue"))}
            type="date"
            min={draft.happenedAt.slice(0, 10)}
            value={draft.nextStepDue}
            onChange={(event) => {
              change({ nextStepDue: event.target.value });
            }}
          />
        </FormField>
      ) : null}
      <Button type="submit" disabled={saving.isPending}>
        {t(contact ? "save" : "add")}
      </Button>
    </Form>
  );
}
