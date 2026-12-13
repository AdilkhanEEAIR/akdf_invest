"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { themeChoices, type ThemeChoice } from "@/shared/lib";
import { Button, Menu } from "@/shared/ui";
import { useThemeChoice } from "../model/use-theme-choice";

const icons: Record<ThemeChoice, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

export function ThemeSwitch() {
  const t = useTranslations("features.theme-switch");
  const [choice, setChoice] = useThemeChoice();
  const Current = icons[choice];

  return (
    <Menu
      trigger={
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("label", { current: t(`choices.${choice}`) })}
        >
          <Current aria-hidden="true" className="size-5" />
        </Button>
      }
      items={themeChoices.map((item) => {
        const Icon = icons[item];
        return {
          id: item,
          label: t(`choices.${item}`),
          icon: <Icon aria-hidden="true" />,
          selected: item === choice,
          onSelect: () => {
            setChoice(item);
          },
        };
      })}
    />
  );
}
