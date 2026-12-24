"use client";

import { CircleCheck, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { Spinner } from "@/shared/ui";
import type { SaveStatus } from "../model/use-application-save";

export function SaveStatusIndicator({ status }: { status: SaveStatus }) {
  const t = useTranslations("features.application-wizard.saveStatus");

  return (
    <p
      role="status"
      aria-live="polite"
      data-status={status}
      className={cn(
        "inline-flex min-h-8 items-center gap-1.5 text-sm whitespace-nowrap",
        (status === "idle" || status === "saving") && "text-fg-muted",
        status === "saved" && "text-fg-success",
        status === "error" && "font-medium text-fg-danger",
      )}
    >
      {status === "saving" ? <Spinner className="size-3.5" /> : null}
      {status === "saved" ? <CircleCheck aria-hidden="true" className="size-4" /> : null}
      {status === "error" ? <TriangleAlert aria-hidden="true" className="size-4" /> : null}
      {t(status)}
    </p>
  );
}
