import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";

const stepKeys = ["application", "rules", "documents", "decision"] as const;

export function HomeSteps() {
  const t = useTranslations("pages.home");

  return (
    <section id="how-it-works" aria-labelledby="how-it-works-title" className="scroll-mt-24">
      <p className="text-xs font-semibold tracking-[0.08em] text-fg-brand uppercase">
        {t("howItWorksOverline")}
      </p>
      <h2
        id="how-it-works-title"
        className="mt-3 font-serif text-3xl font-semibold tracking-tight text-fg sm:text-4xl"
      >
        {t("stepsTitle")}
      </h2>
      <p className="mt-3 max-w-2xl text-lg text-fg-muted">{t("stepsLead")}</p>
      <ol className="mt-10 grid gap-8 md:grid-cols-4 md:gap-0">
        {stepKeys.map((key, index) => {
          const last = index === stepKeys.length - 1;
          return (
            <li key={key} className="flex flex-col gap-3 md:pr-7">
              <div className="flex items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold",
                    last
                      ? "bg-highlight text-fg-on-highlight"
                      : "border-[2.5px] border-highlight bg-page text-fg-brand",
                  )}
                >
                  {index + 1}
                </span>
                {last ? null : (
                  <span
                    aria-hidden="true"
                    className="ml-2 hidden h-0 flex-1 border-t-2 border-dotted border-highlight md:block"
                  />
                )}
              </div>
              <h3 className="text-lg font-semibold text-fg">{t(`steps.${key}.title`)}</h3>
              <p className="text-fg-muted">{t(`steps.${key}.description`)}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
