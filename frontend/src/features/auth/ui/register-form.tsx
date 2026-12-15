"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { activeOptions, useRegions } from "@/entities/reference";
import { registerRequest, roleHomePath, sessionKeys } from "@/entities/session";
import { isApiError } from "@/shared/api";
import { useRouter } from "@/shared/i18n";
import {
  Button,
  FormError,
  FormField,
  Input,
  NativeSelect,
  fieldA11yProps,
  useErrorMessage,
} from "@/shared/ui";
import {
  createRegistrationSchema,
  toRegistrationPayload,
  type RegistrationValues,
} from "../model/registration-schema";
import { SectionLegend } from "./section-legend";
import { INN_LENGTH, digitsInput, legalForms, phoneInput } from "@/entities/organization";
import { PasswordInput } from "./password-input";

type FieldName = FieldPath<RegistrationValues>;

const userFields = [
  { name: "user.full_name", label: "fullName", type: "text", autoComplete: "name" },
  { name: "user.email", label: "email", type: "email", autoComplete: "email" },
  { name: "user.password", label: "password", type: "password", autoComplete: "new-password" },
] as const;

const organizationFields = [
  {
    name: "organization.legal_name",
    label: "legalName",
    type: "text",
    autoComplete: "organization",
  },
  { name: "organization.inn", label: "inn", type: "text", autoComplete: "off" },
  {
    name: "organization.registration_date",
    label: "registrationDate",
    type: "date",
    autoComplete: "off",
  },
  { name: "organization.address", label: "address", type: "text", autoComplete: "street-address" },
  {
    name: "organization.director_full_name",
    label: "directorFullName",
    type: "text",
    autoComplete: "off",
  },
  { name: "organization.contact_phone", label: "contactPhone", type: "tel", autoComplete: "tel" },
  {
    name: "organization.contact_email",
    label: "contactEmail",
    type: "email",
    autoComplete: "email",
  },
  { name: "organization.website", label: "website", type: "url", autoComplete: "url" },
] as const;

const fieldNames: readonly string[] = [
  ...userFields.map((field) => field.name),
  ...organizationFields.map((field) => field.name),
  "organization.legal_form",
  "organization.region_id",
  "organization.employees_count",
];

function isFieldName(name: string): name is FieldName {
  return fieldNames.includes(name);
}

const filters: Partial<Record<FieldName, (value: string) => string>> = {
  "organization.contact_phone": phoneInput,
  "organization.inn": (value) => digitsInput(value, INN_LENGTH),
};

const inputModes: Partial<Record<FieldName, "tel" | "numeric">> = {
  "organization.contact_phone": "tel",
  "organization.inn": "numeric",
};

const BLOCKED_NUMBER_KEYS = new Set(["e", "E", "+", "-", ".", ","]);

function subscribe() {
  return () => undefined;
}

function localToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${String(now.getFullYear())}-${month}-${day}`;
}

function serverToday() {
  return "";
}

export function RegisterForm() {
  const t = useTranslations("features.auth.register");
  const tValidation = useTranslations("features.auth.validation");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const regions = useRegions();
  const [fieldErrorsFromServer, setFieldErrorsFromServer] = useState(false);

  const schema = useMemo(() => createRegistrationSchema((key) => tValidation(key)), [tValidation]);
  const today = useSyncExternalStore(subscribe, localToday, serverToday);
  const form = useForm<RegistrationValues>({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: {
      user: { full_name: "", email: "", password: "" },
      organization: {
        legal_name: "",
        legal_form: "llc",
        inn: "",
        registration_date: "",
        region_id: "",
        address: "",
        director_full_name: "",
        contact_phone: "+996",
        contact_email: "",
        employees_count: 0,
        website: "",
      },
    },
  });

  const serverFieldMessage = (code: string, message: string) => {
    if (code === "already_exists") {
      return tValidation("alreadyExists");
    }
    return code === "not_found" ? tValidation("notFound") : message;
  };

  const registration = useMutation({
    mutationFn: (values: RegistrationValues) =>
      registerRequest(toRegistrationPayload(values, locale)),
    onSuccess: (session) => {
      queryClient.setQueryData(sessionKeys.current(), session);
      router.push(roleHomePath(session.user.role));
    },
    onError: (error) => {
      const details = isApiError(error) ? error.details : [];
      const known = details.filter((detail) => isFieldName(detail.field));
      for (const detail of known) {
        if (isFieldName(detail.field)) {
          form.setError(detail.field, {
            message: serverFieldMessage(detail.code, detail.message),
          });
        }
      }
      setFieldErrorsFromServer(known.length > 0);
    },
  });

  const watched = useWatch({ control: form.control });
  const { errors } = form.formState;
  const userDone = schema.shape.user.safeParse(watched.user).success && !errors.user;
  const organizationDone =
    schema.shape.organization.safeParse(watched.organization).success && !errors.organization;
  const announcement = [
    userDone ? t("sectionAnnounce", { title: t("userSection") }) : "",
    organizationDone ? t("sectionAnnounce", { title: t("organizationSection") }) : "",
  ]
    .filter(Boolean)
    .join(" ");

  const activeRegions = activeOptions(regions.data ?? [], locale);
  const errorOf = (name: FieldName) => form.getFieldState(name, form.formState).error?.message;
  const idOf = (name: FieldName) => name.replace(".", "-");
  const hints: Partial<Record<FieldName, string>> = {
    "organization.contact_phone": t("phoneHint"),
    "organization.inn": t("innHint"),
  };
  const registerField = (name: FieldName) => {
    const registration = form.register(name);
    const filter = filters[name];
    if (!filter) {
      return registration;
    }
    return {
      ...registration,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        event.target.value = filter(event.target.value);
        return registration.onChange(event);
      },
    };
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          registration.mutate(values);
        })(event);
      }}
    >
      <FormError
        message={
          registration.error && !fieldErrorsFromServer
            ? errorMessage(registration.error)
            : undefined
        }
      />
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <fieldset className="flex flex-col gap-4">
        <SectionLegend
          number={1}
          title={t("userSection")}
          done={userDone}
          doneLabel={t("sectionDone")}
        />
        {userFields.map((field) => (
          <FormField
            key={field.name}
            id={idOf(field.name)}
            label={t(field.label)}
            error={errorOf(field.name)}
          >
            {field.type === "password" ? (
              <PasswordInput
                autoComplete={field.autoComplete}
                {...fieldA11yProps(idOf(field.name), errorOf(field.name))}
                {...form.register(field.name)}
              />
            ) : (
              <Input
                type={field.type}
                autoComplete={field.autoComplete}
                {...fieldA11yProps(idOf(field.name), errorOf(field.name))}
                {...form.register(field.name)}
              />
            )}
          </FormField>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-4">
        <SectionLegend
          number={2}
          title={t("organizationSection")}
          done={organizationDone}
          doneLabel={t("sectionDone")}
        />
        <FormField id="organization-legal_form" label={t("legalForm")}>
          <NativeSelect id="organization-legal_form" {...form.register("organization.legal_form")}>
            {legalForms.map((legalForm) => (
              <option key={legalForm} value={legalForm}>
                {t(`legalForms.${legalForm}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField
          id="organization-region_id"
          label={t("region")}
          error={errorOf("organization.region_id")}
        >
          <NativeSelect
            {...fieldA11yProps("organization-region_id", errorOf("organization.region_id"))}
            disabled={regions.isPending}
            {...form.register("organization.region_id")}
          >
            <option value="">{t("chooseRegion")}</option>
            {activeRegions.map((region) => (
              <option key={region.id} value={region.id}>
                {region.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {organizationFields.map((field) => (
          <FormField
            key={field.name}
            id={idOf(field.name)}
            label={t(field.label)}
            error={errorOf(field.name)}
            hint={hints[field.name]}
          >
            <Input
              type={field.type}
              autoComplete={field.autoComplete}
              inputMode={inputModes[field.name]}
              max={field.type === "date" && today ? today : undefined}
              {...fieldA11yProps(idOf(field.name), errorOf(field.name), Boolean(hints[field.name]))}
              {...registerField(field.name)}
            />
          </FormField>
        ))}
        <FormField
          id="organization-employees_count"
          label={t("employeesCount")}
          error={errorOf("organization.employees_count")}
        >
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            onKeyDown={(event) => {
              if (BLOCKED_NUMBER_KEYS.has(event.key)) {
                event.preventDefault();
              }
            }}
            {...fieldA11yProps(
              "organization-employees_count",
              errorOf("organization.employees_count"),
            )}
            {...form.register("organization.employees_count", { valueAsNumber: true })}
          />
        </FormField>
      </fieldset>
      <Button type="submit" loading={registration.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
