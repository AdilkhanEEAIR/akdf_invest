import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";

export function NotFoundPage() {
  const t = useTranslations("pages.not-found");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 px-4 py-20 text-center">
      <p
        aria-hidden="true"
        className="flex items-center font-serif text-[9rem] leading-none font-semibold text-fg-error-code tabular-nums @min-[40rem]:text-[12rem]"
      >
        <span>4</span>
        <span className="not-found-zero not-found-float mx-[0.06em] inline-flex">
          <span className="not-found-spin inline-flex">
            <span className="not-found-boost inline-flex">
              <Image
                src="/icon.png"
                alt=""
                width={512}
                height={512}
                preload
                data-illustration=""
                className="size-[0.78em] cursor-pointer"
              />
            </span>
          </span>
        </span>
        <span>4</span>
      </p>
      <p className="sr-only">{t("overline")}</p>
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
