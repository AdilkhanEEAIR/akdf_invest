import type { Contact, ContactInput, ContactKind } from "@/entities/contact";

export interface ContactDraft {
  kind: ContactKind;
  happenedAt: string;
  participants: string;
  summary: string;
  nextStep: string;
  nextStepDue: string;
}

export type DraftErrors = Partial<
  Record<
    "happenedAt" | "participants" | "summary" | "nextStepDue",
    "required" | "short" | "long" | "in_future" | "before_contact"
  >
>;

const SUMMARY_MIN = 3;
export const SUMMARY_MAX = 2000;
export const PARTICIPANTS_MAX = 300;

function two(value: number): string {
  return String(value).padStart(2, "0");
}

export function localDay(value: Date): string {
  return [value.getFullYear(), two(value.getMonth() + 1), two(value.getDate())].join("-");
}

export function localMinute(value: Date): string {
  return `${localDay(value)}T${two(value.getHours())}:${two(value.getMinutes())}`;
}

export function draftOf(contact: Contact | null, now: Date): ContactDraft {
  return {
    kind: contact?.kind ?? "call",
    happenedAt: localMinute(contact ? new Date(contact.happened_at) : now),
    participants: contact?.participants ?? "",
    summary: contact?.summary ?? "",
    nextStep: contact?.next_step ?? "",
    nextStepDue: contact?.next_step_due ?? "",
  };
}

export function validateDraft(draft: ContactDraft, now: Date): DraftErrors {
  const errors: DraftErrors = {};
  if (draft.happenedAt === "") {
    errors.happenedAt = "required";
  } else if (new Date(draft.happenedAt) > now) {
    errors.happenedAt = "in_future";
  }
  if (draft.participants.trim() === "") {
    errors.participants = "required";
  } else if (draft.participants.trim().length > PARTICIPANTS_MAX) {
    errors.participants = "long";
  }
  const summary = draft.summary.trim();
  if (summary.length < SUMMARY_MIN) {
    errors.summary = summary === "" ? "required" : "short";
  } else if (summary.length > SUMMARY_MAX) {
    errors.summary = "long";
  }
  if (draft.nextStep.trim() !== "") {
    if (draft.nextStepDue === "") {
      errors.nextStepDue = "required";
    } else if (draft.nextStepDue < draft.happenedAt.slice(0, 10)) {
      errors.nextStepDue = "before_contact";
    }
  }
  return errors;
}

export function inputOf(draft: ContactDraft, contact: Contact | null): ContactInput {
  const nextStep = draft.nextStep.trim();
  const sameTime =
    contact !== null && localMinute(new Date(contact.happened_at)) === draft.happenedAt;
  return {
    kind: draft.kind,
    happened_at: sameTime ? contact.happened_at : new Date(draft.happenedAt).toISOString(),
    participants: draft.participants.trim(),
    summary: draft.summary.trim(),
    next_step: nextStep || null,
    next_step_due: nextStep ? draft.nextStepDue : null,
  };
}
