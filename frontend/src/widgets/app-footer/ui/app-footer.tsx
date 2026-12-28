import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { Logo } from "@/shared/ui";

const linkClass =
  "rounded-md text-sm text-fg-on-inverse transition-colors duration-(--duration-fast) hover:text-fg-highlight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg-highlight";

export function AppFooter() {
  const t = useTranslations("widgets.app-footer");

  return (
    <footer className="bg-inverse text-fg-on-inverse group-has-data-cabinet/app:hidden">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 @min-[40rem]:px-6 @min-[48rem]:grid-cols-[1fr_auto_auto]">
        <div className="flex max-w-md flex-col gap-4">
          <Logo tone="inverse" label={t("logo")} className="h-13" />
          <p className="text-sm text-fg-on-inverse-muted">{t("disclaimer")}</p>
        </div>
        <nav aria-label={t("platform")} className="flex flex-col gap-3">
          <p className="text-xs font-semibold tracking-[0.08em] text-fg-highlight uppercase">
            {t("platform")}
          </p>
          <Link href="/precheck" className={linkClass}>
            {t("precheck")}
          </Link>
          <Link href="/results" className={linkClass}>
            {t("results")}
          </Link>
          <Link href="/partners" className={linkClass}>
            {t("partners")}
          </Link>
          <Link href={{ pathname: "/", hash: "fund-conditions" }} className={linkClass}>
            {t("conditions")}
          </Link>
          <Link href="/questions" className={linkClass}>
            {t("question")}
          </Link>
        </nav>
        <nav aria-label={t("account")} className="flex flex-col gap-3">
          <p className="text-xs font-semibold tracking-[0.08em] text-fg-highlight uppercase">
            {t("account")}
          </p>
          <Link href="/login" className={linkClass}>
            {t("signIn")}
          </Link>
          <Link href="/register" className={linkClass}>
            {t("register")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
