import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PasswordResetForm } from "@/features/auth";
import { AuthShell } from "@/widgets/auth-shell";

export function PasswordResetPage() {
  const t = useTranslations("pages.password-reset");

  return (
    <AuthShell>
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-fg-brand">{t("eyebrow")}</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-fg">{t("title")}</h1>
        <p className="text-fg-muted">{t("description")}</p>
      </header>
      <Suspense>
        <PasswordResetForm />
      </Suspense>
    </AuthShell>
  );
}
