"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  acceptInviteRequest,
  checkInviteRequest,
  replaceSession,
  roleHomePath,
  sessionKeys,
} from "@/entities/session";
import { isApiError } from "@/shared/api";
import { Link, useRouter } from "@/shared/i18n";
import {
  Button,
  ErrorState,
  FormError,
  FormField,
  Input,
  LoadingState,
  Outcome,
  PasswordInput,
  buttonVariants,
  fieldA11yProps,
  tileClass,
  useErrorMessage,
} from "@/shared/ui";
import { EMAIL_PATTERN, PASSWORD_MIN_LENGTH } from "../model/validation";

const fields = [
  { name: "full_name", type: "text", autoComplete: "name" },
  { name: "email", type: "email", autoComplete: "email" },
] as const;

function isInvalid(error: unknown) {
  return isApiError(error) && error.code === "auth.token_invalid";
}

export function InviteForm({ intro }: { intro?: ReactNode }) {
  const t = useTranslations("features.auth.invite");
  const tLink = useTranslations("features.auth.link");
  const tValidation = useTranslations("features.auth.validation");
  const errorMessage = useErrorMessage();
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams()?.get("token") ?? "";
  const invite = useQuery({
    queryKey: [...sessionKeys.all, "invite", token],
    queryFn: () => checkInviteRequest(token),
    enabled: token !== "",
    retry: false,
    staleTime: Infinity,
  });
  const schema = useMemo(
    () =>
      z.object({
        full_name: z.string().trim().min(2, tValidation("minLength")).max(150),
        email: z.string().trim().regex(EMAIL_PATTERN, tValidation("email")),
        password: z.string().min(PASSWORD_MIN_LENGTH, tValidation("minLength")).max(128),
      }),
    [tValidation],
  );
  const form = useForm({
    mode: "onTouched",
    resolver: zodResolver(schema),
    defaultValues: { full_name: "", email: "", password: "" },
  });
  const { errors } = form.formState;
  const accept = useMutation({
    mutationFn: (values: z.infer<typeof schema>) =>
      acceptInviteRequest({ ...values, token, locale }),
    onSuccess: (session) => {
      replaceSession(queryClient, session);
      router.push(roleHomePath(session.user.role));
    },
    onError: (error) => {
      if (isApiError(error) && error.details.some((detail) => detail.field === "email")) {
        form.setError("email", { message: tValidation("alreadyExists") });
      }
    },
  });

  if (!token || isInvalid(invite.error) || isInvalid(accept.error)) {
    return (
      <Outcome
        title={t("invalidTitle")}
        text={t("invalidText")}
        reasonsTitle={tLink("why")}
        reasons={[tLink("used"), t("expired"), tLink("cut")]}
      >
        <Link href="/questions" className={buttonVariants({ size: "lg" })}>
          {t("ask")}
        </Link>
        <Link href="/" className={buttonVariants({ size: "lg", variant: "outline" })}>
          {t("home")}
        </Link>
      </Outcome>
    );
  }
  if (invite.isPending) {
    return (
      <>
        {intro}
        <LoadingState rows={3} />
      </>
    );
  }
  if (invite.isError) {
    return (
      <>
        {intro}
        <ErrorState
          error={invite.error}
          onRetry={() => {
            void invite.refetch();
          }}
        />
      </>
    );
  }
  return (
    <>
      {intro}
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          void form.handleSubmit((values) => {
            accept.mutate(values);
          })(event);
        }}
      >
        <div className={tileClass}>
          <p className="text-sm text-fg-muted">{t("company")}</p>
          <p className="font-semibold break-words text-fg">{invite.data.organization_name}</p>
        </div>
        <FormError
          message={accept.error && !errors.email ? errorMessage(accept.error) : undefined}
        />
        {fields.map((field) => (
          <FormField
            key={field.name}
            id={field.name}
            label={t(field.name)}
            error={errors[field.name]?.message}
          >
            <Input
              type={field.type}
              autoComplete={field.autoComplete}
              className="h-12 rounded-xl"
              {...fieldA11yProps(field.name, errors[field.name]?.message)}
              {...form.register(field.name)}
            />
          </FormField>
        ))}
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
        <Button type="submit" size="lg" className="w-full rounded-xl" loading={accept.isPending}>
          {t("submit")}
        </Button>
      </form>
    </>
  );
}
