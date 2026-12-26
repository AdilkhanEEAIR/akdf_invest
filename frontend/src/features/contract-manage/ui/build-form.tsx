"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  contractKeys,
  contractTerms,
  createContract,
  type Contract,
  type ContractKind,
} from "@/entities/contract";
import { ApiError } from "@/shared/api";
import { Button, FormError, InputField, TextareaField, useErrorMessage } from "@/shared/ui";

const MIN_NAME = 5;

interface BuildFormProps {
  projectId: string;
  kind: ContractKind;
  previous: Contract | null;
  onSaved: () => void;
}

export function BuildForm({ projectId, kind, previous, onSaved }: BuildFormProps) {
  const t = useTranslations("features.contract-manage.build");
  const tTerms = useTranslations("entities.contract.terms");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [signatory, setSignatory] = useState(previous?.terms.fund_signatory ?? "");
  const [special, setSpecial] = useState(previous?.terms.special_terms ?? "");
  const [checked, setChecked] = useState(false);
  const build = useMutation({
    mutationFn: () =>
      createContract(projectId, {
        kind,
        fund_signatory: signatory.trim(),
        special_terms: special.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: contractKeys.all });
      onSaved();
    },
  });
  const error = build.error;
  const missing =
    error instanceof ApiError && error.code === "contract.data_missing"
      ? contractTerms.filter((term) => error.details.some((item) => item.field === term))
      : [];
  const signatoryError = signatory.trim().length < MIN_NAME ? t("signatoryRequired") : undefined;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        setChecked(true);
        if (!signatoryError) {
          build.mutate();
        }
      }}
    >
      {missing.length > 0 ? (
        <div role="alert" className="flex flex-col gap-2 rounded-lg bg-danger-soft p-4 text-fg">
          <p className="font-semibold">{t("missing")}</p>
          <ul className="list-disc pl-5">
            {missing.map((term) => (
              <li key={term}>{tTerms(term)}</li>
            ))}
          </ul>
          <p className="text-sm">{t("missingHint")}</p>
        </div>
      ) : (
        <FormError message={error ? errorMessage(error) : undefined} />
      )}
      <p className="text-sm text-fg-muted">{t("source")}</p>
      <InputField
        id="contract-signatory"
        label={t("signatory")}
        value={signatory}
        onValue={setSignatory}
        maxLength={150}
        error={checked ? signatoryError : undefined}
      />
      <TextareaField
        id="contract-special"
        label={t("special")}
        value={special}
        onValue={setSpecial}
        maxLength={4000}
        rows={5}
      />
      <Button type="submit" className="w-fit" loading={build.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
