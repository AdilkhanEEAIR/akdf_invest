"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { expertises, isExpertise, type Expertise } from "@/entities/expert-opinion";
import { createStaffUser, staffRoles, userKeys, type StaffRole } from "@/entities/user";
import {
  Button,
  Form,
  FormError,
  FormField,
  FormSection,
  Input,
  Mark,
  NativeSelect,
  SelectField,
  SheetActions,
  sheetFormClass,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

const EMPTY = {
  email: "",
  full_name: "",
  role: "analyst" as StaffRole,
  expertise: null as Expertise | null,
  password: "",
};

function isStaffRole(value: string): value is StaffRole {
  return staffRoles.some((role) => role === value);
}

export function CreateUserForm() {
  const t = useTranslations("features.user-manage");
  const tExpertise = useTranslations("entities.expert-opinion.expertises");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [values, setValues] = useState(EMPTY);
  const create = useMutation({
    mutationFn: () => createStaffUser(values),
    onSuccess: () => {
      toast.show({ title: tToast("staffCreated"), tone: "success" });
      setValues(EMPTY);
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Form onSubmit={submit} className={sheetFormClass}>
      <FormSection title={t("sections.person")}>
        <FormField id="new-user-email" label={t("email")}>
          <Input
            id="new-user-email"
            type="email"
            required
            value={values.email}
            onChange={(event) => {
              setValues({ ...values, email: event.target.value });
            }}
          />
        </FormField>
        <FormField id="new-user-name" label={t("fullName")}>
          <Input
            id="new-user-name"
            required
            minLength={2}
            value={values.full_name}
            onChange={(event) => {
              setValues({ ...values, full_name: event.target.value });
            }}
          />
        </FormField>
      </FormSection>
      <FormSection title={t("sections.access")}>
        <FormField id="new-user-role" label={t("role")}>
          <NativeSelect
            id="new-user-role"
            value={values.role}
            onChange={(event) => {
              const role = event.target.value;
              if (isStaffRole(role)) {
                setValues({ ...values, role, expertise: role === "expert" ? "legal" : null });
              }
            }}
          >
            {staffRoles.map((role) => (
              <option key={role} value={role}>
                {t(`roles.${role}`)}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        {values.expertise ? (
          <SelectField
            id="new-user-expertise"
            label={t("expertise")}
            value={values.expertise}
            options={expertises.map((value) => ({ value, label: tExpertise(value) }))}
            onValue={(value) => {
              if (isExpertise(value)) {
                setValues({ ...values, expertise: value });
              }
            }}
          />
        ) : null}
        <FormField id="new-user-password" label={t("password")}>
          <Input
            id="new-user-password"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            value={values.password}
            onChange={(event) => {
              setValues({ ...values, password: event.target.value });
            }}
          />
        </FormField>
      </FormSection>
      <SheetActions>
        <FormError message={create.error ? errorMessage(create.error) : undefined} />
        {create.isSuccess ? (
          <p role="status" className="text-sm">
            <Mark tone="good">{t("created")}</Mark>
          </p>
        ) : null}
        <Button type="submit" className="w-full @min-[30rem]:w-fit" loading={create.isPending}>
          {t("create")}
        </Button>
      </SheetActions>
    </Form>
  );
}
