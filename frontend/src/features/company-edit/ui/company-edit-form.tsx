"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm, type FieldPath } from "react-hook-form";
import {
  createOrganizationFieldsSchema,
  legalForms,
  organizationKeys,
  toOrganizationFields,
  toOrganizationUpdate,
  updateMyOrganization,
  useMyOrganization,
  type Organization,
  type OrganizationFieldsValues,
} from "@/entities/organization";
import { activeOptions, useRegions, type Region } from "@/entities/reference";
import { isApiError } from "@/shared/api";
import {
  Button,
  ErrorState,
  FormError,
  FormField,
  Input,
  LoadingState,
  NativeSelect,
  fieldA11yProps,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

type FieldName = FieldPath<OrganizationFieldsValues>;

const textFields = [
  { name: "legal_name", type: "text", autoComplete: "organization" },
  { name: "inn", type: "text", autoComplete: "off" },
  { name: "registration_date", type: "date", autoComplete: "off" },
  { name: "address", type: "text", autoComplete: "street-address" },
  { name: "director_full_name", type: "text", autoComplete: "off" },
  { name: "contact_phone", type: "tel", autoComplete: "tel" },
  { name: "contact_email", type: "email", autoComplete: "email" },
  { name: "website", type: "url", autoComplete: "url" },
] as const;

const fieldNames: readonly string[] = [
  ...textFields.map((field) => field.name),
  "legal_form",
  "region_id",
  "employees_count",
];

function isFieldName(name: string): name is FieldName {
  return fieldNames.includes(name);
}

interface CompanyEditFormProps {
  mode: "profile" | "wizard";
  onSaved?: ((organization: Organization) => void) | undefined;
}

export function CompanyEditForm({ mode, onSaved }: CompanyEditFormProps) {
  const organization = useMyOrganization();
  const regions = useRegions();

  if (organization.isPending || regions.isPending) {
    return <LoadingState rows={6} />;
  }
  if (organization.isError || regions.isError) {
    return (
      <ErrorState
        error={organization.error ?? regions.error}
        onRetry={() => {
          void organization.refetch();
          void regions.refetch();
        }}
      />
    );
  }
  return (
    <CompanyFields
      organization={organization.data}
      regions={regions.data}
      mode={mode}
      onSaved={onSaved}
    />
  );
}

interface CompanyFieldsProps extends CompanyEditFormProps {
  organization: Organization;
  regions: Region[];
}

function CompanyFields({ organization, regions, mode, onSaved }: CompanyFieldsProps) {
  const t = useTranslations("features.company-edit");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);

  const schema = useMemo(
    () => createOrganizationFieldsSchema((key) => t(`validation.${key}`)),
    [t],
  );
  const form = useForm<OrganizationFieldsValues>({
    resolver: zodResolver(schema),
    defaultValues: toOrganizationFields(organization),
  });

  const save = useMutation({
    mutationFn: (values: OrganizationFieldsValues) =>
      updateMyOrganization(toOrganizationUpdate(values)),
    onMutate: () => {
      setSaved(false);
    },
    onSuccess: (updated) => {
      toast.show({ title: tToast("saved"), tone: "success" });
      queryClient.setQueryData(organizationKeys.mine(), updated);
      form.reset(toOrganizationFields(updated));
      setSaved(true);
      onSaved?.(updated);
    },
    onError: (error) => {
      for (const detail of isApiError(error) ? error.details : []) {
        if (isFieldName(detail.field)) {
          form.setError(detail.field, {
            message:
              detail.code === "already_exists"
                ? t("validation.alreadyExists")
                : t("validation.notFound"),
          });
        }
      }
    },
  });

  const errorOf = (name: FieldName) => form.getFieldState(name, form.formState).error?.message;
  const fieldErrors =
    isApiError(save.error) && save.error.details.some((d) => isFieldName(d.field));

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <FormError message={save.error && !fieldErrors ? errorMessage(save.error) : undefined} />
      <div className="grid gap-4 @min-[40rem]:grid-cols-2">
        <FormField id="legal_form" label={t("fields.legal_form")}>
          <NativeSelect id="legal_form" {...form.register("legal_form")}>
            {legalForms.map((legalForm) => (
              <option key={legalForm} value={legalForm}>
                {t(`legalForms.${legalForm}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField id="region_id" label={t("fields.region_id")} error={errorOf("region_id")}>
          <NativeSelect
            {...fieldA11yProps("region_id", errorOf("region_id"))}
            {...form.register("region_id")}
          >
            <option value="">{t("chooseRegion")}</option>
            {activeOptions(regions, locale).map((region) => (
              <option key={region.id} value={region.id}>
                {region.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {textFields.map((field) => (
          <FormField
            key={field.name}
            id={field.name}
            label={t(`fields.${field.name}`)}
            error={errorOf(field.name)}
          >
            <Input
              type={field.type}
              autoComplete={field.autoComplete}
              {...fieldA11yProps(field.name, errorOf(field.name))}
              {...form.register(field.name)}
            />
          </FormField>
        ))}
        <FormField
          id="employees_count"
          label={t("fields.employees_count")}
          error={errorOf("employees_count")}
        >
          <Input
            type="number"
            min={0}
            {...fieldA11yProps("employees_count", errorOf("employees_count"))}
            {...form.register("employees_count", { valueAsNumber: true })}
          />
        </FormField>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? t("saving") : t(mode === "wizard" ? "saveAndContinue" : "save")}
        </Button>
        {saved && mode === "profile" ? (
          <p role="status" className="text-sm text-fg-muted">
            {t("saved")}
          </p>
        ) : null}
      </div>
    </form>
  );
}
