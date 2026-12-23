"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  sessionKeys,
  updateProfileRequest,
  type AuthUserResponse,
  type SessionUser,
} from "@/entities/session";
import { routing, usePathname, useRouter } from "@/shared/i18n";
import {
  Button,
  FormError,
  FormField,
  Input,
  NativeSelect,
  fieldA11yProps,
  useErrorMessage,
} from "@/shared/ui";

const languageNames = { ru: "Русский", ky: "Кыргызча", en: "English" } as const;

export function ProfileForm({ user }: { user: SessionUser }) {
  const t = useTranslations("features.profile-edit");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const schema = useMemo(
    () =>
      z.object({
        full_name: z.string().trim().min(2, t("nameRequired")).max(200),
        locale: z.enum(routing.locales),
      }),
    [t],
  );
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { full_name: user.full_name, locale: user.locale },
  });
  const { errors } = form.formState;
  const save = useMutation({
    mutationFn: updateProfileRequest,
    onSuccess: (updated) => {
      queryClient.setQueryData<AuthUserResponse | null>(sessionKeys.current(), (current) =>
        current ? { ...current, user: updated } : current,
      );
      form.reset({ full_name: updated.full_name, locale: updated.locale });
      if (updated.locale !== user.locale) {
        router.replace(pathname, { locale: updated.locale });
      }
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        void form.handleSubmit((values) => {
          save.mutate(values);
        })(event);
      }}
    >
      <FormError message={save.error ? errorMessage(save.error) : undefined} />
      <FormField id="profile-name" label={t("fullName")} error={errors.full_name?.message}>
        <Input
          autoComplete="name"
          {...fieldA11yProps("profile-name", errors.full_name?.message)}
          {...form.register("full_name")}
        />
      </FormField>
      <FormField id="profile-locale" label={t("locale")}>
        <NativeSelect id="profile-locale" {...form.register("locale")}>
          {routing.locales.map((locale) => (
            <option key={locale} value={locale}>
              {languageNames[locale]}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          className="w-full @min-[40rem]:w-auto"
          loading={save.isPending}
          disabled={!form.formState.isDirty}
        >
          {t("save")}
        </Button>
        {save.isSuccess && !form.formState.isDirty ? (
          <span role="status" className="flex items-center gap-1.5 text-sm text-fg-success">
            <Check aria-hidden="true" className="size-4" />
            {t("saved")}
          </span>
        ) : null}
      </div>
    </form>
  );
}
