import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth";
import { Link } from "@/shared/i18n";
import { AuthShell } from "@/widgets/auth-shell";

export function LoginPage() {
  const t = useTranslations("pages.login");

  return (
    <AuthShell>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight text-fg">{t("title")}</h1>
        <p className="text-fg-muted">{t("description")}</p>
      </header>
      <Suspense>
        <LoginForm />
      </Suspense>
      <p className="text-center text-sm text-fg-muted">
        {t("noAccount")}{" "}
        <Link
          href="/register"
          className="font-semibold text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-current"
        >
          {t("register")}
        </Link>
      </p>
    </AuthShell>
  );
}
