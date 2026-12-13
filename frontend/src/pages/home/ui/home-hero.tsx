import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { Button, RouteMap } from "@/shared/ui";
import { HeroFigures } from "./hero-figures";

export function HomeHero() {
  const t = useTranslations("pages.home");

  return (
    <section className="bg-inverse text-fg-on-inverse">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 pt-14 pb-12 sm:px-6 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="flex flex-col items-start gap-6">
            <p className="inline-flex items-center gap-2 rounded-full bg-fg-on-inverse/10 px-3 py-1 text-xs font-medium text-fg-on-inverse-muted">
              <span aria-hidden="true" className="size-2 rounded-full bg-highlight" />
              {t("disclaimer")}
            </p>
            <h1 className="max-w-xl font-serif text-4xl leading-tight font-semibold text-balance sm:text-5xl lg:text-[3.5rem] lg:leading-[1.15]">
              {t("title")}
            </h1>
            <p className="max-w-xl text-lg text-fg-on-inverse-muted">{t("lead")}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="onDark">
                <Link href="/precheck">
                  {t("checkProject")}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="text-fg-on-inverse hover:bg-fg-on-inverse/10 hover:text-fg-on-inverse"
              >
                <Link href={{ pathname: "/", hash: "how-it-works" }}>{t("howItWorksTitle")}</Link>
              </Button>
            </div>
          </div>
          <RouteMap
            labels={[t("route.check"), t("route.apply"), t("route.analyze"), t("route.decide")]}
            scale={t("route.scale")}
            north={t("route.north")}
            className="max-w-[640px] justify-self-center"
          />
        </div>
        <HeroFigures />
      </div>
    </section>
  );
}
