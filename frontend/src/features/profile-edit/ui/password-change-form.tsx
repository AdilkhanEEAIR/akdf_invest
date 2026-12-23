"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { PASSWORD_MIN_LENGTH, changePasswordRequest } from "@/entities/session";
import {
  Button,
  FormError,
  FormField,
  PasswordInput,
  fieldA11yProps,
  useErrorMessage,
} from "@/shared/ui";

const empty = { current: "", password: "", repeat: "" };

export function PasswordChangeForm() {
  const t = useTranslations("features.profile-edit");
  const errorMessage = useErrorMessage();
  const schema = useMemo(
    () =>
      z
        .object({
          current: z.string().min(1, t("currentRequired")),
          password: z.string().min(PASSWORD_MIN_LENGTH, t("tooShort")),
          repeat: z.string(),
        })
        .refine((values) => values.password === values.repeat, {
          path: ["repeat"],
          error: t("mismatch"),
        }),
    [t],
  );
  const form = useForm({ mode: "onTouched", resolver: zodResolver(schema), defaultValues: empty });
  const { errors } = form.formState;
  const change = useMutation({
    mutationFn: (values: typeof empty) => changePasswordRequest(values.current, values.password),
    onSuccess: () => {
      form.reset(empty);
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          change.mutate(values);
        })(event);
      }}
    >
      <FormError message={change.error ? errorMessage(change.error) : undefined} />
      <FormField id="current-password" label={t("current")} error={errors.current?.message}>
        <PasswordInput
          autoComplete="current-password"
          {...fieldA11yProps("current-password", errors.current?.message)}
          {...form.register("current")}
        />
      </FormField>
      <FormField
        id="new-password"
        label={t("new")}
        hint={t("hint")}
        error={errors.password?.message}
      >
        <PasswordInput
          autoComplete="new-password"
          {...fieldA11yProps("new-password", errors.password?.message, true)}
          {...form.register("password")}
        />
      </FormField>
      <FormField id="repeat-password" label={t("repeat")} error={errors.repeat?.message}>
        <PasswordInput
          autoComplete="new-password"
          {...fieldA11yProps("repeat-password", errors.repeat?.message)}
          {...form.register("repeat")}
        />
      </FormField>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="w-full @min-[40rem]:w-auto" loading={change.isPending}>
          {t("changePassword")}
        </Button>
        {change.isSuccess ? (
          <span role="status" className="flex items-center gap-1.5 text-sm text-fg-success">
            <Check aria-hidden="true" className="size-4" />
            {t("passwordChanged")}
          </span>
        ) : null}
      </div>
    </form>
  );
}
