import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";

export function AppFooter() {
  const t = useTranslations("widgets.app-footer");

  return (
    <footer className="border-t bg-muted">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
        <p>{t("disclaimer")}</p>
        <Link href="/results" className="mt-2 inline-block underline-offset-4 hover:underline">
          {t("results")}
        </Link>
      </div>
    </footer>
  );
}
