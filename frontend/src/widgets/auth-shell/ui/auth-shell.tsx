import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Logo, RouteMap } from "@/shared/ui";

const factKeys = ["precheck", "status", "decision"] as const;

export function AuthShell({ children }: { children: ReactNode }) {
  const t = useTranslations("widgets.auth-shell");
  const app = useTranslations("app");

  return (
    <main className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <section className="hidden flex-col gap-8 overflow-hidden bg-inverse px-12 pt-12 text-fg-on-inverse lg:flex">
        <Logo name={app("name")} caption={t("caption")} tone="inverse" />
        <p className="max-w-lg font-serif text-4xl leading-tight font-semibold">{t("headline")}</p>
        <ul className="flex flex-col gap-4">
          {factKeys.map((key) => (
            <li key={key} className="flex items-center gap-3 text-fg-on-inverse-muted">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-highlight">
                <Check aria-hidden="true" className="size-3.5 text-fg-on-highlight" />
              </span>
              {t(`facts.${key}`)}
            </li>
          ))}
        </ul>
        <RouteMap
          labels={[t("route.check"), t("route.apply"), t("route.analyze"), t("route.decide")]}
          scale={t("route.scale")}
          north={t("route.north")}
          className="mt-auto max-w-xl"
        />
      </section>
      <div className="flex items-start justify-center px-4 py-12 sm:px-6 lg:items-center">
        <div className="flex w-full max-w-md flex-col gap-6">{children}</div>
      </div>
    </main>
  );
}
