import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth";
import { Link } from "@/shared/i18n";
import { buttonVariants } from "@/shared/ui";
import { AuthShell } from "@/widgets/auth-shell";

export function LoginPage() {
  const t = useTranslations("pages.login");

  return (
    <AuthShell>
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-fg-brand">{t("eyebrow")}</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-fg">{t("title")}</h1>
        <p className="text-fg-muted">{t("description")}</p>
      </header>
      <Suspense>
        <LoginForm />
      </Suspense>
      <div className="flex flex-col gap-4">
        <p className="flex items-center gap-3 text-sm text-fg-muted">
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
          {t("noAccount")}
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </p>
        <Link
          href="/register"
          className={buttonVariants({
            variant: "outline",
            size: "lg",
            className: "w-full rounded-xl",
          })}
        >
          {t("register")}
        </Link>
      </div>
    </AuthShell>
  );
}
