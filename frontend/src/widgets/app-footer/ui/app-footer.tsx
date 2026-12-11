import { useTranslations } from "next-intl";

export function AppFooter() {
  const t = useTranslations("widgets.app-footer");

  return (
    <footer className="border-t bg-muted">
      <div className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
        <p>{t("disclaimer")}</p>
      </div>
    </footer>
  );
}
