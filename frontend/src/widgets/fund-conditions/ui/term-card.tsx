"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/shared/lib";
import { ConditionCard } from "./condition-card";
import { addMonths, useToday } from "./dates";
import { INTRO_EASE, useIntro } from "./use-intro";

export function TermCard({
  months,
  decisionMonths,
  note,
}: {
  months: number;
  decisionMonths: number;
  note?: string | undefined;
}) {
  const t = useTranslations("widgets.fund-conditions.term");
  const { ref, play, still } = useIntro<HTMLDivElement>();
  const today = useToday();
  const [hovered, setHovered] = useState<number | null>(null);
  const years = months / 12;
  const count = Math.max(1, Math.ceil(years));
  const entry = today ? addMonths(today, decisionMonths) : null;
  const startYear = entry ? entry.getFullYear() : null;
  const endYear = entry ? addMonths(entry, months).getFullYear() : null;

  const caption =
    hovered === null
      ? startYear !== null && endYear !== null
        ? t("plan", { start: String(startYear), end: String(endYear) })
        : null
      : startYear !== null
        ? t("yearOfTerm", {
            year: String(startYear + hovered),
            value: hovered + 1,
            total: count,
          })
        : t("yearPlain", { value: hovered + 1, total: count });

  return (
    <ConditionCard
      ref={ref}
      title={t("heading")}
      value={t("value", { value: years })}
      detail={t("months", { value: months })}
    >
      <div
        className="mt-8 flex gap-1.5"
        onPointerLeave={() => {
          setHovered(null);
        }}
      >
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className="flex flex-1 flex-col items-center gap-2"
            onPointerEnter={() => {
              setHovered(index);
            }}
          >
            <span
              aria-hidden="true"
              className={cn(
                "relative block h-12 w-full overflow-hidden rounded-lg bg-sunken transition-[translate,box-shadow] duration-(--duration-base) ease-(--ease-out)",
                hovered === index && "-translate-y-1 shadow-(--elevation-md)",
              )}
            >
              <motion.span
                className="absolute inset-0 origin-left bg-brand"
                style={{ opacity: 0.3 + (0.7 * (index + 1)) / count }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: play ? Math.min(Math.max(years - index, 0), 1) : 0 }}
                transition={{
                  duration: still ? 0 : 0.3,
                  delay: still ? 0 : 0.1 + index * 0.08,
                  ease: INTRO_EASE,
                }}
              />
            </span>
            <span
              className={cn(
                "text-xs tabular-nums",
                hovered === index ? "font-semibold text-fg-brand" : "text-fg-muted",
              )}
            >
              {startYear !== null ? startYear + index : index + 1}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-4 min-h-10 text-sm text-fg">{caption}</p>
      {note ? <p className="mt-4 text-sm text-fg-muted">{note}</p> : null}
    </ConditionCard>
  );
}
