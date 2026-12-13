"use client";

import { Glasses, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useA11ySettings } from "@/features/a11y-mode";
import {
  a11yDefaults,
  a11yOptions,
  cn,
  isA11yScheme,
  withA11yOption,
  type A11yGroup,
  type A11ySettings,
} from "@/shared/lib";
import { Button } from "@/shared/ui";

const schemeColors: Record<A11ySettings["scheme"], { background: string; color: string }> = {
  bw: { background: "#ffffff", color: "#000000" },
  wb: { background: "#000000", color: "#ffffff" },
  blue: { background: "#9dd1ff", color: "#063462" },
  beige: { background: "#f7f3d6", color: "#4d4b43" },
  green: { background: "#3b2716", color: "#a9e44d" },
};

export function A11yToolbar({ initial }: { initial: A11ySettings | null }) {
  const t = useTranslations("widgets.a11y-toolbar");
  const [settings, setSettings] = useA11ySettings(initial);

  if (!settings) {
    return null;
  }
  const entries = [
    { group: "size", options: a11yOptions.size.map((o) => ({ o, label: t(`options.size.${o}`) })) },
    {
      group: "scheme",
      options: a11yOptions.scheme.map((o) => ({ o, label: t(`options.scheme.${o}`) })),
    },
    {
      group: "spacing",
      options: a11yOptions.spacing.map((o) => ({ o, label: t(`options.spacing.${o}`) })),
    },
    { group: "font", options: a11yOptions.font.map((o) => ({ o, label: t(`options.font.${o}`) })) },
    {
      group: "images",
      options: a11yOptions.images.map((o) => ({ o, label: t(`options.images.${o}`) })),
    },
    {
      group: "motion",
      options: a11yOptions.motion.map((o) => ({ o, label: t(`options.motion.${o}`) })),
    },
  ] as const satisfies readonly { group: A11yGroup; options: unknown }[];

  return (
    <section
      aria-labelledby="a11y-toolbar-title"
      className="relative z-[1150] border-b-2 border-line-card bg-surface"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="a11y-toolbar-title"
            className="flex items-center gap-2 text-base font-semibold text-fg"
          >
            <Glasses aria-hidden="true" className="size-5" />
            {t("title")}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSettings(a11yDefaults);
              }}
            >
              <RotateCcw aria-hidden="true" />
              {t("reset")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setSettings(null);
              }}
            >
              {t("off")}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-4">
          {entries.map(({ group, options }) => (
            <div
              key={group}
              role="radiogroup"
              aria-labelledby={`a11y-${group}`}
              className="flex flex-col gap-1.5"
            >
              <span id={`a11y-${group}`} className="text-sm font-medium text-fg">
                {t(`groups.${group}`)}
              </span>
              <div className="flex flex-wrap gap-1">
                {options.map(({ o: option, label }) => (
                  <label
                    key={option}
                    className={cn(
                      "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast) has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-line-brand",
                      settings[group] === option
                        ? "border-line-brand bg-brand-soft text-fg-brand"
                        : "border-line-field text-fg hover:border-line-brand-soft",
                    )}
                  >
                    <input
                      type="radio"
                      name={`a11y-${group}`}
                      value={option}
                      className="sr-only"
                      checked={settings[group] === option}
                      onChange={() => {
                        setSettings(withA11yOption(settings, group, option));
                      }}
                    />
                    {isA11yScheme(option) ? (
                      <span
                        aria-hidden="true"
                        className="grid size-6 place-items-center rounded-sm border border-current text-xs font-bold"
                        style={schemeColors[option]}
                      >
                        А
                      </span>
                    ) : null}
                    <span className={group === "scheme" ? "sr-only" : undefined}>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
