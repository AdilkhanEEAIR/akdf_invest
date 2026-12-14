import { useTranslations } from "next-intl";
import { RegisterForm } from "@/features/auth";
import { Link } from "@/shared/i18n";
import { AuthShell } from "@/widgets/auth-shell";

const needKeys = ["inn", "region", "phone", "password", "synthetic"] as const;

export function RegisterPage() {
  const t = useTranslations("pages.register");

  return (
    <AuthShell
      aside={
        <div className="flex max-w-sm flex-col gap-3 rounded-2xl border border-fg-on-inverse/12 p-5">
          <p className="text-sm font-semibold text-fg-on-inverse">{t("needs.title")}</p>
          <ul className="flex flex-col gap-2 text-sm text-fg-on-inverse-muted">
            {needKeys.map((key) => (
              <li key={key} className="flex items-center gap-2.5">
                <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-highlight" />
                {t(`needs.items.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      }
    >
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-fg-brand">{t("eyebrow")}</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-fg">{t("title")}</h1>
        <p className="text-fg-muted">{t("description")}</p>
      </header>
      <RegisterForm />
      <p className="text-center text-sm text-fg-muted">
        {t("haveAccount")}{" "}
        <Link
          href="/login"
          className="font-semibold text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-current"
        >
          {t("login")}
        </Link>
      </p>
    </AuthShell>
  );
}
