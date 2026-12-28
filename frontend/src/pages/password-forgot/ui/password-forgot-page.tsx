import { useTranslations } from "next-intl";
import { PasswordForgotForm } from "@/features/auth";
import { Link } from "@/shared/i18n";
import { AuthShell } from "@/widgets/auth-shell";

export function PasswordForgotPage() {
  const t = useTranslations("pages.password-forgot");

  const intro = (
    <header className="flex flex-col gap-3">
      <p className="text-sm font-semibold text-fg-brand">{t("eyebrow")}</p>
      <h1 className="font-serif text-4xl font-semibold tracking-tight text-fg">{t("title")}</h1>
      <p className="text-fg-muted">{t("description")}</p>
    </header>
  );

  return (
    <AuthShell>
      <PasswordForgotForm intro={intro} />
      <Link
        href="/login"
        className="self-start text-sm font-medium text-fg-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
      >
        {t("back")}
      </Link>
    </AuthShell>
  );
}
