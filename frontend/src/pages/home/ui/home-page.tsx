import { useTranslations } from "next-intl";
import NextLink from "next/link";
import { Link } from "@/shared/i18n";
import { Button, Card, CardDescription, CardHeader, CardTitle } from "@/shared/ui";
import { FundConditionsBlock } from "@/widgets/fund-conditions";

const stepKeys = ["application", "rules", "documents", "decision"] as const;

export function HomePage() {
  const t = useTranslations("pages.home");

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12">
      <section className="flex flex-col items-start gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">{t("lead")}</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <NextLink href="#how-it-works">{t("howItWorksLink")}</NextLink>
          </Button>
          <Button asChild variant="outline">
            <Link href="/login">{t("signIn")}</Link>
          </Button>
        </div>
      </section>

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

      <section className="mt-12 rounded-lg border bg-secondary p-4 text-secondary-foreground">
        <p>{t("disclaimer")}</p>
      </section>
    </main>
  );
}
