"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useApplications } from "@/entities/application";
import {
  createLetter,
  letterKeys,
  updateLetter,
  uploadLetterFile,
  type Letter,
  type LetterDirection,
  type LetterInput,
} from "@/entities/letter";
import { isoDay } from "@/shared/lib";
import {
  Button,
  FileField,
  Form,
  FormError,
  InputField,
  SelectField,
  Sheet,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const LINE_MAX = 300;
const LINE_MIN = 2;
const BODY_MAX = 20_000;
const NUMBER_MAX = 60;
const APPLICATIONS = { page_size: 100, in_work: true };

interface LetterFormProps {
  direction: LetterDirection;
  letter?: Letter | undefined;
  withApplications: boolean;
  onSaved: (letter: Letter) => void;
}

function orNull(value: string): string | null {
  return value.trim() || null;
}

function LetterForm({ direction, letter, withApplications, onSaved }: LetterFormProps) {
  const t = useTranslations("features.letter-process.form");
  const tToast = useTranslations("shared.toast.letter");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const applications = useApplications(APPLICATIONS, withApplications);
  const [today] = useState(() => isoDay(new Date()));
  const [counterparty, setCounterparty] = useState(letter?.counterparty ?? "");
  const [subject, setSubject] = useState(letter?.subject ?? "");
  const [body, setBody] = useState(letter?.body ?? "");
  const [theirNumber, setTheirNumber] = useState(letter?.their_number ?? "");
  const [theirDate, setTheirDate] = useState(letter?.their_date ?? "");
  const [applicationId, setApplicationId] = useState(letter?.application?.id ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [checked, setChecked] = useState(false);
  const incoming = direction === "incoming";
  const errors = {
    counterparty: counterparty.trim().length < LINE_MIN ? t("errors.counterparty") : undefined,
    subject: subject.trim().length < LINE_MIN ? t("errors.subject") : undefined,
    theirDate: theirDate > today ? t("errors.theirDate") : undefined,
  };
  const save = useMutation({
    mutationFn: async () => {
      const input: LetterInput = {
        counterparty: counterparty.trim(),
        subject: subject.trim(),
        body: orNull(body),
        their_number: orNull(theirNumber),
        their_date: theirDate || null,
        application_id: withApplications
          ? applicationId || null
          : (letter?.application?.id ?? null),
      };
      const saved = letter
        ? await updateLetter(letter.id, input)
        : await createLetter(direction, input);
      const file = files[0];
      if (!file) {
        return saved;
      }
      try {
        return await uploadLetterFile(saved.id, file);
      } catch (error) {
        if (letter) {
          throw error;
        }
        toast.show({ title: t("fileFailed"), description: errorMessage(error), tone: "danger" });
        return saved;
      }
    },
    onSuccess: (saved) => {
      toast.show({
        title: letter
          ? tToast("updated")
          : incoming
            ? tToast("registered", { number: saved.number ?? "" })
            : tToast("drafted"),
        tone: "success",
      });
      onSaved(saved);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: letterKeys.all });
    },
  });
  const linked = letter?.application;
  const options = (applications.data?.items ?? []).map((item) => ({
    value: item.id,
    label: [item.number, item.title].filter(Boolean).join(" · "),
  }));
  if (linked && !options.some((option) => option.value === linked.id)) {
    options.unshift({
      value: linked.id,
      label: [linked.number, linked.title].filter(Boolean).join(" · "),
    });
  }

  return (
    <Form
      own
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!errors.counterparty && !errors.subject && !errors.theirDate) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      {letter && letter.approvals.length > 0 ? (
        <p role="note" className="rounded-lg bg-brand-subtle px-4 py-3 text-sm text-fg">
          {t("restart")}
        </p>
      ) : null}
      <InputField
        id="letter-counterparty"
        label={t(incoming ? "from" : "to")}
        maxLength={LINE_MAX}
        value={counterparty}
        onValue={setCounterparty}
        error={checked ? errors.counterparty : undefined}
      />
      <InputField
        id="letter-subject"
        label={t("subject")}
        maxLength={LINE_MAX}
        value={subject}
        onValue={setSubject}
        error={checked ? errors.subject : undefined}
      />
      {incoming ? (
        <div className="grid grid-cols-2 items-start gap-4">
          <InputField
            id="letter-their-number"
            label={t("theirNumber")}
            maxLength={NUMBER_MAX}
            value={theirNumber}
            onValue={setTheirNumber}
          />
          <InputField
            id="letter-their-date"
            type="date"
            label={t("theirDate")}
            max={today}
            value={theirDate}
            onValue={setTheirDate}
            error={checked ? errors.theirDate : undefined}
          />
        </div>
      ) : null}
      <TextareaField
        id="letter-text"
        label={t(incoming ? "summary" : "body")}
        hint={incoming ? t("summaryHint") : undefined}
        rows={incoming ? 5 : 10}
        maxLength={BODY_MAX}
        value={body}
        onValue={setBody}
      />
      {withApplications ? (
        <SelectField
          id="letter-application"
          label={t("application")}
          hint={t("applicationHint")}
          placeholder={t("noApplication")}
          value={applicationId}
          onValue={setApplicationId}
          options={options}
        />
      ) : null}
      <FileField
        id="letter-file"
        label={t("file")}
        hint={t(letter?.file_name ? "fileReplace" : "fileHint")}
        chooseLabel={t("chooseFile")}
        accept=".pdf,.jpg,.jpeg,.png"
        files={files}
        onFiles={setFiles}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t(letter ? "save" : incoming ? "register" : "draft")}
      </Button>
    </Form>
  );
}

interface LetterSheetProps extends LetterFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LetterSheet({ open, onOpenChange, ...form }: LetterSheetProps) {
  const t = useTranslations("features.letter-process.form");
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t(form.letter ? "title.edit" : `title.${form.direction}`)}
      closeLabel={t("close")}
    >
      <LetterForm {...form} />
    </Sheet>
  );
}
