"use client";

import { useTranslations } from "next-intl";
import { useCurrentSession } from "@/entities/session";
import { PasswordChangeForm, ProfileForm } from "@/features/profile-edit";
import {
  Avatar,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingState,
  PageHeader,
} from "@/shared/ui";

export function ProfilePage() {
  const t = useTranslations("pages.profile");
  const { data: session } = useCurrentSession();

  if (!session) {
    return <LoadingState />;
  }
  const { user } = session;

  return (
    <div className="flex max-w-[70rem] flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-5">
        <Avatar name={user.full_name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-fg">{user.full_name}</p>
          <p className="truncate text-sm text-fg-muted">{user.email}</p>
        </div>
        <span className="rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-fg-brand">
          {t(`roles.${user.role}`)}
        </span>
      </div>
      <div className="grid gap-6 @min-[64rem]:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("account")}</CardTitle>
            <CardDescription>{t("accountHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm user={user} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("password")}</CardTitle>
            <CardDescription>{t("passwordHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordChangeForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
