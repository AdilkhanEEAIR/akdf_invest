"use client";

import { Glasses } from "lucide-react";
import { useTranslations } from "next-intl";
import { a11yDefaults } from "@/shared/lib";
import { Button } from "@/shared/ui";
import { useA11ySettings } from "../model/use-a11y-settings";

export function A11yButton() {
  const t = useTranslations("features.a11y-mode");
  const [settings, setSettings] = useA11ySettings();

  if (settings) {
    return null;
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="px-2"
      onClick={() => {
        setSettings(a11yDefaults);
      }}
    >
      <Glasses aria-hidden="true" className="size-5" />
      <span className="sr-only 2xl:not-sr-only">{t("enable")}</span>
    </Button>
  );
}
