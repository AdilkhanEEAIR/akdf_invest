"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { portfolioKeys } from "@/entities/portfolio-project";
import { submitReport, type ProjectReport } from "@/entities/project-report";
import {
  Button,
  FileField,
  Form,
  FormError,
  InputField,
  TextareaField,
  useErrorMessage,
} from "@/shared/ui";

const fields = ["revenue", "net_profit", "jobs"] as const;
type Field = (typeof fields)[number];

function initial(value: number | null): string {
  return value === null ? "" : String(value);
}

function isValid(field: Field, text: string): boolean {
  const value = Number(text);
  return text.trim() !== "" && Number.isInteger(value) && (field === "net_profit" || value >= 0);
}

interface ReportFormProps {
  item: ProjectReport;
  onSaved: () => void;
}

export function ReportForm({ item, onSaved }: ReportFormProps) {
  const t = useTranslations("features.report-submit");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [figures, setFigures] = useState<Record<Field, string>>({
    revenue: initial(item.revenue),
    net_profit: initial(item.net_profit),
    jobs: initial(item.jobs),
  });
  const [comment, setComment] = useState(item.comment ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [checked, setChecked] = useState(false);
  const send = useMutation({
    mutationFn: () => submitReport(item.id, { ...figures, comment: comment.trim(), file }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });

  return (
    <Form
      own
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (fields.every((field) => isValid(field, figures[field]))) {
          send.mutate();
        }
      }}
    >
      <FormError message={send.error ? errorMessage(send.error) : undefined} />
      {item.note ? <p className="text-fg">{t("returned", { note: item.note })}</p> : null}
      {fields.map((field) => (
        <InputField
          key={field}
          id={`report-${field}`}
          type="number"
          step={1}
          label={t(`fields.${field}`)}
          hint={t(`hints.${field}`)}
          value={figures[field]}
          onValue={(value) => {
            setFigures({ ...figures, [field]: value });
          }}
          error={checked && !isValid(field, figures[field]) ? t(`errors.${field}`) : undefined}
        />
      ))}
      <TextareaField
        id="report-comment"
        label={t("comment")}
        value={comment}
        onValue={setComment}
        maxLength={2000}
      />
      <FileField
        id="report-file"
        label={t("file")}
        hint={t("fileHint")}
        chooseLabel={item.file?.filename ?? t("choose")}
        accept=".pdf,.jpg,.jpeg,.png"
        files={file ? [file] : []}
        onFiles={(files) => {
          setFile(files[0] ?? null);
        }}
      />
      <Button type="submit" className="w-fit" loading={send.isPending}>
        {t("send")}
      </Button>
    </Form>
  );
}
