"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { MeetingNotes, NoteTask } from "@/entities/contact";
import { dayFormat } from "@/shared/lib";
import { Button, ConfirmDialog, FormField, Mark, NativeSelect } from "@/shared/ui";
import { notesDraft, startChoice, toggled, type NotesDraft } from "../model/notes";

interface NotesReviewProps {
  notes: MeetingNotes;
  hasText: boolean;
  onBack: () => void;
  onApply: (draft: NotesDraft) => void;
}

interface PointProps {
  checked: boolean;
  onToggle: () => void;
  text: string;
  verified: boolean;
  details?: string;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-line pt-4">
      <h3 id={id} className="text-sm font-semibold text-fg">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Point({ checked, onToggle, text, verified, details }: PointProps) {
  const t = useTranslations("features.contact-log.notes");
  const id = useId();
  return (
    <li className="flex items-start gap-3 py-1.5 text-sm">
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-(--bg-accent)"
        checked={checked}
        aria-describedby={`${id}-details`}
        onChange={onToggle}
      />
      <div className="flex min-w-0 flex-col items-start gap-1">
        <label htmlFor={id} className="break-words text-fg">
          {text}
        </label>
        <div id={`${id}-details`} className="flex flex-col items-start gap-1 text-fg-muted">
          {details ? <span>{details}</span> : null}
          {verified ? null : <Mark tone="warning">{t("notFound")}</Mark>}
        </div>
      </div>
    </li>
  );
}

export function NotesReview({ notes, hasText, onBack, onApply }: NotesReviewProps) {
  const t = useTranslations("features.contact-log.notes");
  const tConfirm = useTranslations("shared.confirm");
  const day = dayFormat(useLocale(), { day: "numeric", month: "long", year: "numeric" });
  const [choice, setChoice] = useState(() => startChoice(notes));
  const [replacing, setReplacing] = useState(false);
  const start = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    start.current?.focus();
  }, []);
  const dueOf = (task: NoteTask) =>
    task.due_on
      ? t("due", { date: day(task.due_on) })
      : task.due_quote
        ? t("dueQuote", { quote: task.due_quote })
        : null;
  const apply = () => {
    onApply(
      notesDraft(notes, choice, { decisions: t("decided"), tasks: t("assigned"), due: dueOf }),
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <p ref={start} tabIndex={-1} className="text-sm text-fg-muted outline-none">
        {t("generated")}
      </p>
      <Section title={t("summary")}>
        <p className="text-sm break-words whitespace-pre-line text-fg">{notes.summary}</p>
      </Section>
      <Section title={t("participants")}>
        <p className="text-sm break-words text-fg">
          {notes.participants.length > 0 ? notes.participants.join("; ") : t("noParticipants")}
        </p>
      </Section>
      <Section title={t("decisions")}>
        {notes.decisions.length > 0 ? (
          <ul className="flex flex-col">
            {notes.decisions.map((item, index) => (
              <Point
                key={index}
                checked={choice.decisions.has(index)}
                text={item.text}
                verified={item.verified}
                onToggle={() => {
                  setChoice({ ...choice, decisions: toggled(choice.decisions, index) });
                }}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">{t("noDecisions")}</p>
        )}
      </Section>
      <Section title={t("tasks")}>
        {notes.tasks.length > 0 ? (
          <>
            <ul className="flex flex-col">
              {notes.tasks.map((task, index) => (
                <Point
                  key={index}
                  checked={choice.tasks.has(index)}
                  text={task.text}
                  verified={task.verified}
                  details={[task.owner, dueOf(task)].filter(Boolean).join(", ")}
                  onToggle={() => {
                    const tasks = toggled(choice.tasks, index);
                    const nextStep =
                      choice.nextStep !== null && tasks.has(choice.nextStep)
                        ? choice.nextStep
                        : null;
                    setChoice({ ...choice, tasks, nextStep });
                  }}
                />
              ))}
            </ul>
            <FormField id="notes-step" label={t("nextStep")}>
              <NativeSelect
                id="notes-step"
                value={choice.nextStep === null ? "" : String(choice.nextStep)}
                onChange={(event) => {
                  const { value } = event.target;
                  setChoice({ ...choice, nextStep: value === "" ? null : Number(value) });
                }}
              >
                <option value="">{t("noStep")}</option>
                {notes.tasks.map((task, index) =>
                  choice.tasks.has(index) ? (
                    <option key={index} value={index}>
                      {task.text}
                    </option>
                  ) : null,
                )}
              </NativeSelect>
            </FormField>
          </>
        ) : (
          <p className="text-sm text-fg-muted">{t("noTasks")}</p>
        )}
      </Section>
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          onClick={() => {
            if (hasText) {
              setReplacing(true);
            } else {
              apply();
            }
          }}
        >
          {t("apply")}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          {t("backToNotes")}
        </Button>
      </div>
      <ConfirmDialog
        open={replacing}
        onOpenChange={setReplacing}
        title={t("replace.title")}
        description={t("replace.description")}
        confirmLabel={t("replace.action")}
        cancelLabel={tConfirm("cancel")}
        onConfirm={apply}
      />
    </div>
  );
}
