import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { Button, NotFoundArt } from "@/shared/ui";

export function NotFoundPage() {
  const t = useTranslations("pages.not-found");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 px-4 py-20 text-center">
      <NotFoundArt className="w-72" />
      <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
        {t("overline")}
      </p>
      <h1 className="font-serif text-4xl font-semibold tracking-tight text-fg">{t("title")}</h1>
      <p className="max-w-lg text-lg text-fg-muted">{t("text")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/">{t("home")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/precheck">{t("precheck")}</Link>
        </Button>
      </div>
    </main>
  );
}
