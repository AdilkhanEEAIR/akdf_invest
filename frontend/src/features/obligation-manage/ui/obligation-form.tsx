"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  createObligation,
  obligationKinds,
  obligationPeriods,
  updateObligation,
  type Obligation,
  type ObligationKind,
  type ObligationPeriod,
} from "@/entities/obligation";
import { portfolioKeys } from "@/entities/portfolio-project";
import { Button, FormError, InputField, SelectField, useErrorMessage } from "@/shared/ui";

const MIN_TITLE = 3;

interface ObligationFormProps {
  projectId: string;
  item: Obligation | null;
  onSaved: () => void;
}

export function ObligationForm({ projectId, item, onSaved }: ObligationFormProps) {
  const t = useTranslations("features.obligation-manage");
  const tEntity = useTranslations("entities.obligation");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(item?.title ?? "");
  const [kind, setKind] = useState<ObligationKind>(item?.kind ?? "one_time");
  const [period, setPeriod] = useState<ObligationPeriod>(item?.period ?? "quarter");
  const [due, setDue] = useState(item?.due_on ?? "");
  const [checked, setChecked] = useState(false);
  const recurring = kind === "recurring";
  const save = useMutation({
    mutationFn: () => {
      const body = {
        title: title.trim(),
        kind,
        period: recurring ? period : null,
        due_on: due || null,
      };
      return item ? updateObligation(item.id, body) : createObligation(projectId, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
      onSaved();
    },
  });
  const titleError = title.trim().length < MIN_TITLE ? t("errors.title") : undefined;
  const dueError = recurring && !due ? t("errors.due") : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!titleError && !dueError) {
          save.mutate();
        }
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <InputField
        id="obligation-title"
        label={t("title")}
        value={title}
        onValue={setTitle}
        maxLength={500}
        error={checked ? titleError : undefined}
      />
      <SelectField
        id="obligation-kind"
        label={t("kind")}
        hint={t(`kindHints.${kind}`)}
        value={kind}
        onValue={(next) => {
          setKind(obligationKinds.find((value) => value === next) ?? "one_time");
        }}
        options={obligationKinds.map((value) => ({ value, label: tEntity(`kinds.${value}`) }))}
      />
      {recurring ? (
        <SelectField
          id="obligation-period"
          label={t("period")}
          value={period}
          onValue={(next) => {
            setPeriod(obligationPeriods.find((value) => value === next) ?? "quarter");
          }}
          options={obligationPeriods.map((value) => ({
            value,
            label: tEntity(`periods.${value}`),
          }))}
        />
      ) : null}
      <InputField
        id="obligation-due"
        type="date"
        label={recurring ? t("firstDue") : t("due")}
        value={due}
        onValue={setDue}
        error={checked ? dueError : undefined}
      />
      <Button type="submit" className="w-fit" loading={save.isPending}>
        {t(item ? "save" : "add")}
      </Button>
    </form>
  );
}
