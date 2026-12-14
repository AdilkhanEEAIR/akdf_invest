"use client";

import { Glasses, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { Popover } from "radix-ui";
import { useState } from "react";
import {
  a11yDefaults,
  a11yOptions,
  cn,
  duration,
  ease,
  exitDuration,
  isA11yActive,
  isA11yScheme,
  withA11yOption,
  type A11yGroup,
  type A11ySettings,
} from "@/shared/lib";
import { Button } from "@/shared/ui";
import { useA11ySettings } from "../model/use-a11y-settings";

const schemeColors: Record<A11ySettings["scheme"], { background: string; color: string }> = {
  default: { background: "#ffffff", color: "#7a1f2b" },
  bw: { background: "#ffffff", color: "#000000" },
  wb: { background: "#000000", color: "#ffffff" },
  blue: { background: "#9dd1ff", color: "#063462" },
  beige: { background: "#f7f3d6", color: "#4d4b43" },
  green: { background: "#3b2716", color: "#a9e44d" },
};

export function A11yMenu() {
  const t = useTranslations("features.a11y-mode");
  const [stored, setSettings] = useA11ySettings();
  const [open, setOpen] = useState(false);
  const settings = stored ?? a11yDefaults;
  const active = isA11yActive(settings);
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
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("open")}
          data-active={active || undefined}
          className="relative px-2"
        >
          <Glasses aria-hidden="true" className="size-5" />
          <span className="sr-only @min-[96rem]:not-sr-only">{t("enable")}</span>
          {active ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1 size-2 rounded-full bg-brand ring-2 ring-surface"
            />
          ) : null}
        </Button>
      </Popover.Trigger>
      <AnimatePresence>
        {open ? (
          <Popover.Portal forceMount>
            <Popover.Content
              forceMount
              asChild
              align="end"
              sideOffset={8}
              collisionPadding={16}
              aria-labelledby="a11y-menu-title"
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                const panel = event.currentTarget;
                if (panel instanceof HTMLElement) {
                  panel.focus({ preventScroll: true });
                }
              }}
            >
              <motion.div
                tabIndex={-1}
                className="z-[1300] flex max-h-[min(80vh,44rem)] w-[min(30rem,calc(100vw-2rem))] origin-(--radix-popover-content-transform-origin) flex-col gap-5 overflow-y-auto rounded-2xl border-2 border-line-card bg-surface p-5 shadow-lg outline-none"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{
                  opacity: 0,
                  scale: 0.98,
                  transition: { duration: exitDuration(duration.base) },
                }}
                transition={{ duration: duration.base, ease: ease.out }}
              >
                <div className="flex flex-col gap-1">
                  <h2
                    id="a11y-menu-title"
                    className="flex items-center gap-2 text-base font-semibold text-fg"
                  >
                    <Glasses aria-hidden="true" className="size-5 text-fg-brand" />
                    {t("title")}
                  </h2>
                  <p className="text-sm text-fg-muted">{t("description")}</p>
                </div>
                {entries.map(({ group, options }) => (
                  <div
                    key={group}
                    role="radiogroup"
                    aria-labelledby={`a11y-${group}`}
                    className="flex flex-col gap-2"
                  >
                    <span id={`a11y-${group}`} className="text-sm font-medium text-fg">
                      {t(`groups.${group}`)}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {options.map(({ o: option, label }) => (
                        <label
                          key={option}
                          className={cn(
                            "relative inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border-2 px-3 text-sm font-medium transition-colors duration-(--duration-fast) has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-line-brand",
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
                          <span className={group === "scheme" ? "sr-only" : undefined}>
                            {label}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!active}
                    onClick={() => {
                      setSettings(a11yDefaults);
                    }}
                  >
                    <RotateCcw aria-hidden="true" />
                    {t("off")}
                  </Button>
                  <Popover.Close asChild>
                    <Button type="button" size="sm">
                      {t("done")}
                    </Button>
                  </Popover.Close>
                </div>
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        ) : null}
      </AnimatePresence>
    </Popover.Root>
  );
}
