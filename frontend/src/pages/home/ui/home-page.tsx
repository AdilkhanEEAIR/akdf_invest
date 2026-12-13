import { useTranslations } from "next-intl";
import { Card, CardDescription, CardHeader, CardTitle } from "@/shared/ui";
import { FundConditionsBlock } from "@/widgets/fund-conditions";
import { HomeHero } from "./home-hero";

const stepKeys = ["application", "rules", "documents", "decision"] as const;

export function HomePage() {
  const t = useTranslations("pages.home");

  return (
    <main>
      <HomeHero />
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
        <section id="how-it-works" className="mt-12 flex flex-col gap-4">
          <h2 className="text-xl font-semibold tracking-tight">{t("howItWorksTitle")}</h2>
          <ol className="grid gap-4 sm:grid-cols-2">
            {stepKeys.map((key) => (
              <li key={key}>
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle>{t(`steps.${key}.title`)}</CardTitle>
                    <CardDescription>{t(`steps.${key}.description`)}</CardDescription>
                  </CardHeader>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-12">
          <FundConditionsBlock />
        </div>
      </div>
    </main>
  );
}
