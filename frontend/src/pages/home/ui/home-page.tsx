import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { Button } from "@/shared/ui";
import { FundConditionsBlock } from "@/widgets/fund-conditions";
import { HomeHero } from "./home-hero";
import { HomeSectors } from "./home-sectors";
import { HomeSteps } from "./home-steps";

export function HomePage() {
  const t = useTranslations("pages.home");

  return (
    <main>
      <HomeHero />
      <div className="mx-auto w-full max-w-7xl px-4 py-20 @min-[40rem]:px-6">
        <HomeSteps />
      </div>
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-7xl px-4 py-20 @min-[40rem]:px-6">
          <FundConditionsBlock />
        </div>
      </div>
      <div className="mx-auto w-full max-w-7xl px-4 py-20 @min-[40rem]:px-6">
        <HomeSectors />
      </div>
      <div className="mx-auto w-full max-w-7xl px-4 pb-20 @min-[40rem]:px-6">
        <section className="flex flex-col items-start gap-6 rounded-3xl bg-inverse px-8 py-12 text-fg-on-inverse shadow-md @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between @min-[48rem]:px-14">
          <div className="flex max-w-2xl flex-col gap-2">
            <h2 className="font-serif text-3xl font-semibold">{t("cta.title")}</h2>
            <p className="text-lg text-fg-on-inverse-muted">{t("cta.text")}</p>
          </div>
          <Button asChild variant="onDark">
            <Link href="/precheck">
              {t("cta.action")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </section>
      </div>
    </main>
  );
}
