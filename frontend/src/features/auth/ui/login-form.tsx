"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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
  const [shown, setShown] = useState(false);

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
      className="flex flex-col gap-5"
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
          className="h-12 rounded-xl"
          {...fieldA11yProps("email", errors.email?.message)}
          {...form.register("email")}
        />
      </FormField>
      <FormField id="password" label={t("password")} error={errors.password?.message}>
        <div className="relative">
          <Input
            type={shown ? "text" : "password"}
            autoComplete="current-password"
            className="h-12 rounded-xl pr-12"
            {...fieldA11yProps("password", errors.password?.message)}
            {...form.register("password")}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={shown ? t("hidePassword") : t("showPassword")}
            aria-pressed={shown}
            className="absolute top-1/2 right-1.5 -translate-y-1/2 text-fg-muted"
            onClick={() => {
              setShown((value) => !value);
            }}
          >
            {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
      </FormField>
      <Button type="submit" size="lg" className="mt-1 w-full rounded-xl" loading={login.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
