"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAssignmentPeople } from "@/entities/assignment";
import { isoDay } from "@/shared/lib";
import {
  Button,
  Form,
  FormError,
  InputField,
  QueryState,
  TextareaField,
  useErrorMessage,
} from "@/shared/ui";
import { useLetterMove } from "./use-letter-move";

const TEXT_MIN = 3;
const TEXT_MAX = 700;
const MAX_EXECUTORS = 10;

interface ResolutionFormProps {
  letterId: string;
  onSaved: () => void;
}

export function ResolutionForm({ letterId, onSaved }: ResolutionFormProps) {
  const t = useTranslations("features.letter-process.resolution");
  const tRole = useTranslations("features.assignment-manage.form");
  const errorMessage = useErrorMessage();
  const people = useAssignmentPeople();
  const [today] = useState(() => isoDay(new Date()));
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [executors, setExecutors] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const move = useLetterMove(letterId, onSaved);
  const errors = {
    text: text.trim().length < TEXT_MIN ? t("errors.text") : undefined,
    due: !due || due < today ? t("errors.due") : undefined,
    executors: executors.length === 0 ? t("errors.executors") : undefined,
  };

  return (
    <Form
      own
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!errors.text && !errors.due && !errors.executors) {
          move.mutate({
            action: "resolutions",
            body: { text: text.trim(), due_on: due, executor_ids: executors },
          });
        }
      }}
    >
      <FormError message={move.error ? errorMessage(move.error) : undefined} />
      <TextareaField
        id="resolution-text"
        label={t("text")}
        rows={4}
        maxLength={TEXT_MAX}
        value={text}
        onValue={setText}
        error={checked ? errors.text : undefined}
      />
      <QueryState query={people} rows={3}>
        {(items) => (
          <fieldset
            className="flex flex-col gap-2"
            aria-describedby={checked && errors.executors ? "executors-error" : undefined}
          >
            <legend className="mb-1 text-sm font-medium text-fg">{t("executors")}</legend>
            {items.map((person) => {
              const picked = executors.includes(person.id);
              return (
                <label
                  key={person.id}
                  className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm text-fg has-checked:border-line-brand has-checked:bg-brand-subtle"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-(--bg-accent)"
                    checked={picked}
                    disabled={!picked && executors.length >= MAX_EXECUTORS}
                    onChange={() => {
                      setExecutors(
                        picked
                          ? executors.filter((id) => id !== person.id)
                          : [...executors, person.id],
                      );
                    }}
                  />
                  <span className="flex min-w-0 flex-col break-words">
                    <span>{`${person.full_name} · ${tRole(`roles.${person.role}`)}`}</span>
                    {person.substitute_name ? (
                      <span className="text-fg-muted">
                        {tRole("substitute", { name: person.substitute_name })}
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
            {checked && errors.executors ? (
              <p id="executors-error" role="alert" className="text-sm text-fg-danger">
                {errors.executors}
              </p>
            ) : null}
          </fieldset>
        )}
      </QueryState>
      <InputField
        id="resolution-due"
        type="date"
        label={t("due")}
        min={today}
        value={due}
        onValue={setDue}
        error={checked ? errors.due : undefined}
      />
      <Button type="submit" className="w-fit" loading={move.isPending}>
        {t("submit")}
      </Button>
    </Form>
  );
}
