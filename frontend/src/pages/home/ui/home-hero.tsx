import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { Button, ParticleBridge } from "@/shared/ui";
import { HeroFigures } from "./hero-figures";

export function HomeHero() {
  const t = useTranslations("pages.home");

  return (
    <section className="bg-inverse text-fg-on-inverse">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 pt-14 pb-12 @min-[40rem]:px-6 @min-[64rem]:pt-20">
        <div className="grid items-center gap-10 @min-[64rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="flex flex-col items-start gap-6">
            <h1 className="max-w-xl font-serif text-4xl leading-tight font-semibold text-balance @min-[40rem]:text-5xl @min-[64rem]:text-[3.5rem] @min-[64rem]:leading-[1.15]">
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
              <Button asChild variant="onDarkOutline">
                <Link href={{ pathname: "/", hash: "how-it-works" }}>{t("howItWorksTitle")}</Link>
              </Button>
            </div>
          </div>
          <ParticleBridge
            labels={[t("bridge.azerbaijan"), t("bridge.kyrgyzstan")]}
            className="max-w-[640px] justify-self-center"
          />
        </div>
        <HeroFigures />
      </div>
    </section>
  );
}
