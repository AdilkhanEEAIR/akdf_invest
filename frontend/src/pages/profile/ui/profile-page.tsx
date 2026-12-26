"use client";

import { useTranslations } from "next-intl";
import { useCurrentSession } from "@/entities/session";
import { EmailChoice, PasswordChangeForm, ProfileForm } from "@/features/profile-edit";
import { SecondStepSettings } from "@/features/second-step";
import { SubstitutionSettings } from "@/features/substitution-edit";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  LoadingState,
  PageHeader,
} from "@/shared/ui";

const withSubstitute = new Set(["analyst", "board", "admin"]);

export function ProfilePage() {
  const t = useTranslations("pages.profile");
  const { data: session } = useCurrentSession();

  if (!session) {
    return <LoadingState />;
  }
  const { user } = session;

  return (
    <div className="flex max-w-[47.5rem] flex-col gap-6">
      <PageHeader title={t("title")} description={`${user.email} · ${t(`roles.${user.role}`)}`} />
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
          <CardTitle>{t("secondStep")}</CardTitle>
          <CardDescription>{t("secondStepHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <SecondStepSettings />
        </CardContent>
      </Card>
      {withSubstitute.has(user.role) ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("substitution")}</CardTitle>
            <CardDescription>{t("substitutionHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <SubstitutionSettings />
          </CardContent>
        </Card>
      ) : null}
      {user.role === "applicant" ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("emails")}</CardTitle>
            <CardDescription>{t("emailsHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <EmailChoice user={user} />
          </CardContent>
        </Card>
      ) : null}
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
  );
}
