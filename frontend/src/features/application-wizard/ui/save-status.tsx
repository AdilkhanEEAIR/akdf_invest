"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { SaveStatus } from "../model/use-application-save";

export function SaveStatusIndicator({ status }: { status: SaveStatus }) {
  const t = useTranslations("features.application-wizard.saveStatus");

  return (
    <p
      role="status"
      aria-live="polite"
      className={cn("text-sm", status === "error" ? "text-destructive" : "text-muted-foreground")}
    >
      {status === "idle" ? "" : t(status)}
    </p>
  );
}
