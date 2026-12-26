"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CircleCheck, Link2Off } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { resetPasswordRequest } from "@/entities/session";
import { isApiError } from "@/shared/api";
import {
  Button,
  FormError,
  FormField,
  PasswordInput,
  fieldA11yProps,
  useErrorMessage,
} from "@/shared/ui";
import { PASSWORD_MIN_LENGTH } from "../model/validation";
import { Outcome } from "./outcome";

export function PasswordResetForm() {
  const t = useTranslations("features.auth.reset");
  const tValidation = useTranslations("features.auth.validation");
  const errorMessage = useErrorMessage();
  const token = useSearchParams()?.get("token") ?? "";
  const schema = useMemo(
    () =>
      z
        .object({
          password: z.string().min(PASSWORD_MIN_LENGTH, t("tooShort")),
          repeat: z.string().min(1, tValidation("required")),
        })
        .refine((values) => values.password === values.repeat, {
          path: ["repeat"],
          error: t("mismatch"),
        }),
    [t, tValidation],
  );
  const form = useForm({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { password: "", repeat: "" },
  });
  const { errors } = form.formState;
  const reset = useMutation({
    mutationFn: (password: string) => resetPasswordRequest(token, password),
  });
  const invalid = !token || (isApiError(reset.error) && reset.error.code === "auth.token_invalid");

  if (reset.isSuccess) {
    return (
      <Outcome
        icon={<CircleCheck aria-hidden="true" className="size-5" />}
        title={t("doneTitle")}
        text={t("doneText")}
        href="/login"
        action={t("signIn")}
      />
    );
  }
  if (invalid) {
    return (
      <Outcome
        icon={<Link2Off aria-hidden="true" className="size-5" />}
        title={t("invalidTitle")}
        text={t("invalidText")}
        href="/password/forgot"
        action={t("requestNew")}
      />
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          reset.mutate(values.password);
        })(event);
      }}
    >
      <FormError message={reset.error ? errorMessage(reset.error) : undefined} />
      <FormField
        id="password"
        label={t("password")}
        hint={t("hint")}
        error={errors.password?.message}
      >
        <PasswordInput
          autoComplete="new-password"
          className="h-12 rounded-xl"
          {...fieldA11yProps("password", errors.password?.message, true)}
          {...form.register("password")}
        />
      </FormField>
      <FormField id="repeat" label={t("repeat")} error={errors.repeat?.message}>
        <PasswordInput
          autoComplete="new-password"
          className="h-12 rounded-xl"
          {...fieldA11yProps("repeat", errors.repeat?.message)}
          {...form.register("repeat")}
        />
      </FormField>
      <Button type="submit" size="lg" className="w-full rounded-xl" loading={reset.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
