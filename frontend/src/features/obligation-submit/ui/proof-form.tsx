"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { submitObligation, type Obligation } from "@/entities/obligation";
import { portfolioKeys } from "@/entities/portfolio-project";
import { Button, FileField, FormError, TextareaField, useErrorMessage } from "@/shared/ui";

interface ProofFormProps {
  item: Obligation;
  onSaved: () => void;
}

export function ProofForm({ item, onSaved }: ProofFormProps) {
  const t = useTranslations("features.obligation-submit");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [comment, setComment] = useState(item.comment ?? "");
  const [checked, setChecked] = useState(false);
  const send = useMutation({
    mutationFn: (proof: File) => submitObligation(item.id, proof, comment.trim()),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (file) {
          send.mutate(file);
        }
      }}
    >
      <FormError message={send.error ? errorMessage(send.error) : undefined} />
      {item.note ? <p className="text-fg">{t("returned", { note: item.note })}</p> : null}
      <FileField
        id="proof-file"
        label={t("file")}
        hint={t("fileHint")}
        chooseLabel={t("choose")}
        accept=".pdf,.jpg,.jpeg,.png"
        files={file ? [file] : []}
        onFiles={(files) => {
          setFile(files[0] ?? null);
        }}
        error={checked && !file ? t("fileRequired") : undefined}
      />
      <TextareaField
        id="proof-comment"
        label={t("comment")}
        value={comment}
        onValue={setComment}
        maxLength={2000}
      />
      <Button type="submit" className="w-fit" loading={send.isPending}>
        {t("send")}
      </Button>
    </form>
  );
}
