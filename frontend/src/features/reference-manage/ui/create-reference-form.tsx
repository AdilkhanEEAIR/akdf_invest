"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { createReference, referenceKeys, type ReferenceKind } from "@/entities/reference";
import { Button, FormError, FormField, Input, useErrorMessage, useToast } from "@/shared/ui";

const EMPTY = { code: "", name_ru: "", name_ky: "", name_en: "", latitude: "", longitude: "" };
const textFields = ["code", "name_ru", "name_ky", "name_en"] as const;

export function CreateReferenceForm({ kind }: { kind: ReferenceKind }) {
  const t = useTranslations("features.reference-manage");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [values, setValues] = useState(EMPTY);
  const create = useMutation({
    mutationFn: () =>
      createReference(kind, {
        code: values.code,
        name_ru: values.name_ru,
        name_ky: values.name_ky,
        name_en: values.name_en,
        ...(kind === "regions"
          ? { latitude: Number(values.latitude), longitude: Number(values.longitude) }
          : {}),
      }),
    onSuccess: () => {
      toast.show({ title: tToast("referenceAdded"), tone: "success" });
      setValues(EMPTY);
      void queryClient.invalidateQueries({ queryKey: referenceKeys[kind] });
    },
  });

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    create.mutate();
  };
  const coordinates = kind === "regions" ? (["latitude", "longitude"] as const) : [];

  return (
    <form
      onSubmit={submit}
      className="grid gap-4 rounded-xl border border-dashed border-line-field bg-page p-5 @min-[48rem]:grid-cols-3"
    >
      <h3 className="font-semibold text-fg @min-[48rem]:col-span-3">{t(`create.${kind}`)}</h3>
      {textFields.map((name) => (
        <FormField key={name} id={`${kind}-${name}`} label={t(`fields.${name}`)}>
          <Input
            id={`${kind}-${name}`}
            required
            value={values[name]}
            onChange={(event) => {
              setValues({ ...values, [name]: event.target.value });
            }}
          />
        </FormField>
      ))}
      {coordinates.map((name) => (
        <FormField key={name} id={`${kind}-${name}`} label={t(`fields.${name}`)}>
          <Input
            id={`${kind}-${name}`}
            type="number"
            step="0.0001"
            required
            value={values[name]}
            onChange={(event) => {
              setValues({ ...values, [name]: event.target.value });
            }}
          />
        </FormField>
      ))}
      <div className="flex flex-col gap-2 @min-[48rem]:col-span-3">
        <FormError message={create.error ? errorMessage(create.error) : undefined} />
        <Button type="submit" className="w-fit" loading={create.isPending}>
          {t("add")}
        </Button>
      </div>
    </form>
  );
}
