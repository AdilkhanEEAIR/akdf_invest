"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  loginRequest,
  replaceSession,
  safeNextPath,
  sessionHomePath,
  useCurrentSession,
  type AuthUserResponse,
} from "@/entities/session";
import { Link, useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  Button,
  FormError,
  FormField,
  Input,
  PasswordInput,
  fieldA11yProps,
  noticeClass,
  useErrorMessage,
} from "@/shared/ui";
import { EMAIL_PATTERN } from "../model/validation";
import { LoginCodeForm } from "./login-code-form";

export function LoginForm() {
  const t = useTranslations("features.auth.login");
  const tValidation = useTranslations("features.auth.validation");
  const errorMessage = useErrorMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const requestedPath = safeNextPath(searchParams?.get("next"));
  const idle = searchParams?.get("reason") === "idle";
  const { data: currentSession } = useCurrentSession();
  const [codeToken, setCodeToken] = useState<string | null>(null);

  useEffect(() => {
    if (currentSession) {
      router.replace(sessionHomePath(currentSession, requestedPath));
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

  const enter = (session: AuthUserResponse) => {
    replaceSession(queryClient, session);
    router.push(sessionHomePath(session, requestedPath));
  };
  const login = useMutation({
    mutationFn: loginRequest,
    onSuccess: (result) => {
      if (result.kind === "code") {
        setCodeToken(result.token);
        form.resetField("password");
      } else {
        enter(result.session);
      }
    },
  });

  if (codeToken) {
    return (
      <LoginCodeForm
        token={codeToken}
        onEntered={enter}
        onRestart={() => {
          setCodeToken(null);
        }}
      />
    );
  }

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
      {idle && !login.error ? (
        <p role="status" className={cn(noticeClass, "px-4 py-3 text-sm text-fg")}>
          {t("idle")}
        </p>
      ) : null}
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
      <FormField
        id="password"
        label={t("password")}
        error={errors.password?.message}
        labelAction={
          <Link
            href="/password/forgot"
            className="text-sm font-medium text-fg-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
          >
            {t("forgot")}
          </Link>
        }
      >
        <PasswordInput
          autoComplete="current-password"
          className="h-12 rounded-xl"
          {...fieldA11yProps("password", errors.password?.message)}
          {...form.register("password")}
        />
      </FormField>
      <Button type="submit" size="lg" className="mt-1 w-full rounded-xl" loading={login.isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
