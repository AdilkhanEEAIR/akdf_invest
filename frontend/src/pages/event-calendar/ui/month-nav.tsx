"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { Button } from "@/shared/ui";

interface MonthNavProps {
  title: string;
  onTurn: (step: number) => void;
  inverse?: boolean;
}

export function MonthNav({ title, onTurn, inverse = false }: MonthNavProps) {
  const t = useTranslations("pages.event-calendar");
  const buttonClass = inverse
    ? "text-fg-on-inverse hover:bg-fg-on-inverse/12 hover:text-fg-on-inverse active:bg-fg-on-inverse/20 focus-visible:outline-fg-on-inverse"
    : "";

  return (
    <div className="flex flex-wrap items-center gap-1">
      <h2
        aria-live="polite"
        className={cn(
          "min-w-0 flex-1 basis-28 font-serif text-xl leading-8 font-semibold",
          inverse ? "text-fg-on-inverse" : "text-fg",
        )}
      >
        {title}
      </h2>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("previous")}
        className={buttonClass}
        onClick={() => {
          onTurn(-1);
        }}
      >
        <ChevronLeft aria-hidden="true" strokeWidth={1.5} className="size-5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t("next")}
        className={buttonClass}
        onClick={() => {
          onTurn(1);
        }}
      >
        <ChevronRight aria-hidden="true" strokeWidth={1.5} className="size-5" />
      </Button>
    </div>
  );
}
