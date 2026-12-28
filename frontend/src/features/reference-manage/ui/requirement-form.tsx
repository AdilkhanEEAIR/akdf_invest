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
  CheckTile,
  Form,
  FormError,
  FormSection,
  InputField,
  SelectField,
  SheetActions,
  sheetFormClass,
  TextareaField,
  useErrorMessage,
} from "@/shared/ui";
import { CodeMark } from "./code-mark";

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
  const tManage = useTranslations("features.reference-manage");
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
    <Form onSubmit={submit} className={sheetFormClass}>
      <FormSection
        title={t("sections.names")}
        aside={withCode ? undefined : <CodeMark>{values.code}</CodeMark>}
      >
        {languages.map((language) => (
          <InputField
            key={language}
            id={`${id}-name-${language}`}
            label={t(`name.${language}`)}
            required
            minLength={2}
            maxLength={200}
            value={values[`name_${language}`]}
            onValue={(value) => {
              setValues({ ...values, [`name_${language}`]: value });
            }}
          />
        ))}
        {withCode ? (
          <InputField
            id={`${id}-code`}
            label={t("code")}
            hint={tManage("codeHint")}
            required
            pattern="[a-z0-9_]{1,40}"
            value={values.code}
            onValue={(value) => {
              setValues({ ...values, code: value });
            }}
          />
        ) : null}
      </FormSection>
      <FormSection title={t("sections.rules")}>
        <div className="grid items-start gap-5 @min-[28rem]:grid-cols-2">
          <SelectField
            id={`${id}-required`}
            label={t("requiredFor")}
            value={values.required_for}
            options={requiredFor.map((stage) => ({
              value: stage,
              label: tDocument(`requiredFor.${stage}`),
            }))}
            onValue={(value) => {
              const next = requiredFor.find((stage) => stage === value);
              setValues({ ...values, required_for: next ?? values.required_for });
            }}
          />
          <SelectField
            id={`${id}-group`}
            label={t("group")}
            value={values.group_code}
            options={requirementGroups.map((group) => ({
              value: group,
              label: tDocument(`groups.${group}`),
            }))}
            onValue={(value) => {
              const next = requirementGroups.find((group) => group === value);
              setValues({ ...values, group_code: next ?? values.group_code });
            }}
          />
        </div>
        <SelectField
          id={`${id}-kind`}
          label={t("kind")}
          hint={t("kindHint")}
          value={values.kind}
          options={documentKinds.map((kind) => ({
            value: kind,
            label: tDocument(`kinds.${kind}`),
          }))}
          onValue={(value) => {
            const next = documentKinds.find((kind) => kind === value);
            setValues({ ...values, kind: next ?? values.kind });
          }}
        />
        <div className="grid items-start gap-5 @min-[28rem]:grid-cols-2">
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-fg">{t("formats")}</legend>
            <div className="grid grid-cols-2 gap-3">
              {formats.map((format) => (
                <CheckTile
                  key={format}
                  checked={values.extensions.includes(format)}
                  onCheckedChange={(checked) => {
                    setValues({
                      ...values,
                      extensions: formats.filter((item) =>
                        item === format ? checked : values.extensions.includes(item),
                      ),
                    });
                  }}
                >
                  {format.toUpperCase()}
                </CheckTile>
              ))}
            </div>
            {values.extensions.length === 0 ? (
              <p className="text-sm text-fg-danger">{t("noFormat")}</p>
            ) : null}
          </fieldset>
          <InputField
            id={`${id}-position`}
            label={t("position")}
            type="number"
            min={1}
            max={999}
            required
            value={Number.isNaN(values.position) ? "" : values.position}
            onValue={(value) => {
              setValues({ ...values, position: value === "" ? Number.NaN : Number(value) });
            }}
          />
        </div>
      </FormSection>
      <FormSection title={t("sections.hints")} description={t("hintsLead")}>
        {languages.map((language) => (
          <TextareaField
            key={language}
            id={`${id}-hint-${language}`}
            label={t(`hint.${language}`)}
            rows={2}
            maxLength={500}
            value={values[`hint_${language}`] ?? ""}
            onValue={(value) => {
              setValues({ ...values, [`hint_${language}`]: optional(value) });
            }}
          />
        ))}
      </FormSection>
      <SheetActions>
        <FormError message={shownError} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={pending} disabled={values.extensions.length === 0}>
            {submitLabel}
          </Button>
          {onCancel ? (
            <Button type="button" variant="outline" onClick={onCancel}>
              {t("cancel")}
            </Button>
          ) : null}
        </div>
      </SheetActions>
    </Form>
  );
}
