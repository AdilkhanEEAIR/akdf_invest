"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { forgotPasswordRequest } from "@/entities/session";
import { Button, FormError, FormField, Input, fieldA11yProps, useErrorMessage } from "@/shared/ui";
import { EMAIL_PATTERN } from "../model/validation";

export function PasswordForgotForm() {
  const t = useTranslations("features.auth.forgot");
  const tValidation = useTranslations("features.auth.validation");
  const errorMessage = useErrorMessage();
  const schema = useMemo(
    () => z.object({ email: z.string().trim().regex(EMAIL_PATTERN, tValidation("email")) }),
    [tValidation],
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: "" } });
  const { errors } = form.formState;
  const send = useMutation({ mutationFn: forgotPasswordRequest });

  if (send.isSuccess) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-2xl bg-sunken p-5">
        <span className="grid size-11 place-items-center rounded-full bg-brand-subtle text-fg-brand">
          <MailCheck aria-hidden="true" className="size-5" />
        </span>
        <p className="font-semibold text-fg">{t("sentTitle")}</p>
        <p className="text-sm text-fg-muted">{t("sentText")}</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          send.mutate(values.email);
        })(event);
      }}
    >
      <FormError message={send.error ? errorMessage(send.error) : undefined} />
      <FormField id="email" label={t("email")} error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          className="h-12 rounded-xl"
          {...fieldA11yProps("email", errors.email?.message)}
          {...form.register("email")}
        />
      </FormField>
      <Button type="submit" size="lg" className="w-full rounded-xl" loading={send.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
