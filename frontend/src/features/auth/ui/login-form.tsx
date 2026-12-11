"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  loginRequest,
  roleHomePath,
  safeNextPath,
  sessionKeys,
  useCurrentSession,
} from "@/entities/session";
import { useRouter } from "@/shared/i18n";
import { Button, FormError, FormField, Input, fieldA11yProps, useErrorMessage } from "@/shared/ui";
import { EMAIL_PATTERN } from "../model/validation";

export function LoginForm() {
  const t = useTranslations("features.auth.login");
  const tValidation = useTranslations("features.auth.validation");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const requestedPath = safeNextPath(searchParams?.get("next"));
  const { data: currentSession } = useCurrentSession();

  useEffect(() => {
    if (currentSession) {
      router.replace(requestedPath ?? roleHomePath(currentSession.user.role));
    }
  }, [currentSession, requestedPath, router]);

  const schema = useMemo(
    () =>
      z.object({
        email: z.string().trim().regex(EMAIL_PATTERN, tValidation("email")),
        password: z.string().min(1, tValidation("required")),
      }),
    [tValidation],
  );

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });
  const { errors } = form.formState;

  const login = useMutation({
    mutationFn: loginRequest,
    onSuccess: (session) => {
      queryClient.setQueryData(sessionKeys.current(), session);
      router.push(requestedPath ?? roleHomePath(session.user.role));
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          login.mutate(values);
        })(event);
      }}
    >
      <FormError message={login.error ? errorMessage(login.error) : undefined} />
      <FormField id="email" label={t("email")} error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          {...fieldA11yProps("email", errors.email?.message)}
          {...form.register("email")}
        />
      </FormField>
      <FormField id="password" label={t("password")} error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="current-password"
          {...fieldA11yProps("password", errors.password?.message)}
          {...form.register("password")}
        />
      </FormField>
      <Button type="submit" disabled={login.isPending}>
        {login.isPending ? t("submitting") : t("submit")}
      </Button>
    </form>
  );
}
