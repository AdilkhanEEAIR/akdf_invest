"use client";

import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import {
  documentKinds,
  requiredFor,
  requirementGroups,
  type RequirementFields,
} from "@/entities/document";
import { isApiError } from "@/shared/api";
import {
  Button,
  Form,
  FormError,
  FormField,
  Input,
  NativeSelect,
  Textarea,
  useErrorMessage,
} from "@/shared/ui";

const languages = ["ru", "ky", "en"] as const;
const formats = ["pdf", "xlsx"] as const;

interface RequirementFormProps {
  id: string;
  initial: RequirementFields;
  withCode?: boolean;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (values: RequirementFields) => void;
  onCancel?: () => void;
}

export function RequirementForm({
  id,
  initial,
  withCode = false,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: RequirementFormProps) {
  const t = useTranslations("features.reference-manage.requirement");
  const tDocument = useTranslations("entities.document");
  const errorMessage = useErrorMessage();
  const [values, setValues] = useState(initial);
  const badFormats =
    isApiError(error) && error.details.some((detail) => detail.field === "extensions");
  let shownError: string | undefined;
  if (error) {
    shownError = badFormats ? t("badFormats") : errorMessage(error);
  }

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(values);
  };
  const optional = (value: string) => (value.trim() === "" ? null : value);

  return (
    <Form onSubmit={submit} className="grid gap-4 @min-[48rem]:grid-cols-3">
      {withCode ? (
        <FormField id={`${id}-code`} label={t("code")}>
          <Input
            id={`${id}-code`}
            required
            pattern="[a-z0-9_]{1,40}"
            value={values.code}
            onChange={(event) => {
              setValues({ ...values, code: event.target.value });
            }}
          />
        </FormField>
      ) : null}
      <FormField id={`${id}-group`} label={t("group")}>
        <NativeSelect
          id={`${id}-group`}
          value={values.group_code}
          onChange={(event) => {
            const next = requirementGroups.find((group) => group === event.target.value);
            setValues({ ...values, group_code: next ?? values.group_code });
          }}
        >
          {requirementGroups.map((group) => (
            <option key={group} value={group}>
              {tDocument(`groups.${group}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id={`${id}-required`} label={t("requiredFor")}>
        <NativeSelect
          id={`${id}-required`}
          value={values.required_for}
          onChange={(event) => {
            const next = requiredFor.find((stage) => stage === event.target.value);
            setValues({ ...values, required_for: next ?? values.required_for });
          }}
        >
          {requiredFor.map((stage) => (
            <option key={stage} value={stage}>
              {tDocument(`requiredFor.${stage}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id={`${id}-position`} label={t("position")}>
        <Input
          id={`${id}-position`}
          type="number"
          min={1}
          max={999}
          required
          value={Number.isNaN(values.position) ? "" : values.position}
          onChange={(event) => {
            setValues({ ...values, position: event.target.valueAsNumber });
          }}
        />
      </FormField>
      <FormField id={`${id}-kind`} label={t("kind")} hint={t("kindHint")}>
        <NativeSelect
          id={`${id}-kind`}
          aria-describedby={`${id}-kind-hint`}
          value={values.kind}
          onChange={(event) => {
            const next = documentKinds.find((kind) => kind === event.target.value);
            setValues({ ...values, kind: next ?? values.kind });
          }}
        >
          {documentKinds.map((kind) => (
            <option key={kind} value={kind}>
              {tDocument(`kinds.${kind}`)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <fieldset className="flex flex-col gap-2 @min-[48rem]:col-span-2">
        <legend className="mb-2 text-sm font-medium text-fg">{t("formats")}</legend>
        <div className="flex gap-4">
          {formats.map((format) => (
            <label key={format} className="flex min-h-11 items-center gap-2 text-sm text-fg">
              <input
                type="checkbox"
                className="size-4 accent-(--bg-accent)"
                checked={values.extensions.includes(format)}
                onChange={(event) => {
                  setValues({
                    ...values,
                    extensions: formats.filter((item) =>
                      item === format ? event.target.checked : values.extensions.includes(item),
                    ),
                  });
                }}
              />
              {format.toUpperCase()}
            </label>
          ))}
        </div>
        {values.extensions.length === 0 ? (
          <p className="text-sm text-fg-danger">{t("noFormat")}</p>
        ) : null}
      </fieldset>
      {languages.map((language) => (
        <FormField key={language} id={`${id}-name-${language}`} label={t(`name.${language}`)}>
          <Input
            id={`${id}-name-${language}`}
            required
            minLength={2}
            maxLength={200}
            value={values[`name_${language}`]}
            onChange={(event) => {
              setValues({ ...values, [`name_${language}`]: event.target.value });
            }}
          />
        </FormField>
      ))}
      {languages.map((language) => (
        <FormField key={language} id={`${id}-hint-${language}`} label={t(`hint.${language}`)}>
          <Textarea
            id={`${id}-hint-${language}`}
            rows={2}
            maxLength={500}
            value={values[`hint_${language}`] ?? ""}
            onChange={(event) => {
              setValues({ ...values, [`hint_${language}`]: optional(event.target.value) });
            }}
          />
        </FormField>
      ))}
      <div className="flex flex-col gap-3 @min-[48rem]:col-span-3">
        <FormError message={shownError} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={pending} disabled={values.extensions.length === 0}>
            {submitLabel}
          </Button>
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              {t("cancel")}
            </Button>
          ) : null}
        </div>
      </div>
    </Form>
  );
}
