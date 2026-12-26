"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { contractKeys, signContract, type Contract } from "@/entities/contract";
import { isoDay } from "@/shared/lib";
import { Button, FileField, FormError, InputField, useErrorMessage } from "@/shared/ui";

interface SignFormProps {
  contract: Contract;
  onSaved: () => void;
}

export function SignForm({ contract, onSaved }: SignFormProps) {
  const t = useTranslations("features.contract-manage.sign");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [today] = useState(() => isoDay(new Date()));
  const [date, setDate] = useState(today);
  const [scan, setScan] = useState<File | null>(null);
  const [checked, setChecked] = useState(false);
  const sign = useMutation({
    mutationFn: (file: File) => signContract(contract.id, date, file),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all });
      onSaved();
    },
  });
  const dateError = !date || date > today ? t("dateRequired") : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (scan && !dateError) {
          sign.mutate(scan);
        }
      }}
    >
      <FormError message={sign.error ? errorMessage(sign.error) : undefined} />
      <p className="text-sm text-fg-muted">{t("final")}</p>
      <InputField
        id="contract-date"
        type="date"
        label={t("date")}
        max={today}
        value={date}
        onValue={setDate}
        error={checked ? dateError : undefined}
      />
      <FileField
        id="contract-scan"
        label={t("scan")}
        hint={t("scanHint")}
        chooseLabel={t("choose")}
        accept=".pdf,.jpg,.jpeg,.png"
        files={scan ? [scan] : []}
        onFiles={(files) => {
          setScan(files[0] ?? null);
        }}
        error={checked && !scan ? t("scanRequired") : undefined}
      />
      <Button type="submit" className="w-fit" loading={sign.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
