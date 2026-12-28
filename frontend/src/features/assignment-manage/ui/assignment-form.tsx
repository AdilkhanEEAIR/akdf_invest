"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  ASSIGNMENT_TEXT_MAX,
  ASSIGNMENT_TEXT_MIN,
  assignmentKeys,
  createAssignment,
  useAssignmentPeople,
} from "@/entities/assignment";
import { isApiError } from "@/shared/api";
import { isoDay } from "@/shared/lib";
import {
  Button,
  Form,
  FormError,
  InputField,
  SelectField,
  Sheet,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

interface AssignmentFormProps {
  applicationId?: string | undefined;
  onSaved: () => void;
}

function codeOf(error: unknown, field: string): string | undefined {
  return isApiError(error)
    ? error.details.find((detail) => detail.field === field)?.code
    : undefined;
}

export function AssignmentForm({ applicationId, onSaved }: AssignmentFormProps) {
  const t = useTranslations("features.assignment-manage.form");
  const tToast = useTranslations("shared.toast");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const people = useAssignmentPeople();
  const [today] = useState(() => isoDay(new Date()));
  const [assignee, setAssignee] = useState("");
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [checked, setChecked] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      createAssignment({
        assignee_id: assignee,
        text: text.trim(),
        due_on: due,
        application_id: applicationId ?? null,
      }),
    onSuccess: () => {
      toast.show({ title: tToast("assignmentGiven"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      onSaved();
    },
  });
  const noAccess = codeOf(save.error, "assignee_id") === "no_access";
  const errors = {
    assignee: assignee ? undefined : t("errors.assignee"),
    text: text.trim().length < ASSIGNMENT_TEXT_MIN ? t("errors.text") : undefined,
    due: !due || due < today ? t("errors.due") : undefined,
  };
  const chosen = people.data?.find((person) => person.id === assignee);

  return (
    <Form
      own
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!errors.assignee && !errors.text && !errors.due) {
          save.mutate();
        }
      }}
    >
      <FormError
        message={
          save.error && !noAccess
            ? errorMessage(save.error)
            : people.error
              ? errorMessage(people.error)
              : undefined
        }
      />
      <SelectField
        id="assignment-assignee"
        label={t("assignee")}
        hint={
          chosen?.substitute_name ? t("substitute", { name: chosen.substitute_name }) : undefined
        }
        placeholder={t("choose")}
        value={assignee}
        onValue={(value) => {
          save.reset();
          setAssignee(value);
        }}
        options={(people.data ?? []).map((person) => ({
          value: person.id,
          label: `${person.full_name} · ${t(`roles.${person.role}`)}`,
        }))}
        error={noAccess ? t("errors.noAccess") : checked ? errors.assignee : undefined}
      />
      <TextareaField
        id="assignment-text"
        label={t("text")}
        rows={5}
        maxLength={ASSIGNMENT_TEXT_MAX}
        value={text}
        onValue={setText}
        error={checked ? errors.text : undefined}
      />
      <InputField
        id="assignment-due"
        type="date"
        label={t("due")}
        min={today}
        value={due}
        onValue={setDue}
        error={checked ? errors.due : undefined}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t("give")}
      </Button>
    </Form>
  );
}

interface AssignmentSheetProps {
  applicationId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AssignmentSheet({ applicationId, open, onOpenChange }: AssignmentSheetProps) {
  const t = useTranslations("features.assignment-manage.form");
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t(applicationId ? "hintApplication" : "hint")}
      closeLabel={t("close")}
    >
      <AssignmentForm
        applicationId={applicationId}
        onSaved={() => {
          onOpenChange(false);
        }}
      />
    </Sheet>
  );
}
