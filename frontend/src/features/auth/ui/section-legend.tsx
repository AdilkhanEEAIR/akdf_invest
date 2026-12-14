"use client";

import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/shared/lib";

const EASE = [0.23, 1, 0.32, 1] as const;

export function SectionLegend({
  number,
  title,
  done,
  doneLabel,
}: {
  number: number;
  title: string;
  done: boolean;
  doneLabel: string;
}) {
  const still = useReducedMotionConfig() === true;
  const time = (seconds: number) => (still ? 0 : seconds);

  return (
    <legend className="mb-2 flex items-center gap-2.5 text-base font-semibold text-fg">
      <span
        aria-hidden="true"
        className={cn(
          "relative grid size-7 place-items-center rounded-full text-xs text-fg-on-brand transition-colors duration-300 ease-(--ease-out)",
          done ? "section-done bg-data-success" : "bg-brand",
        )}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {done ? (
            <motion.svg
              key="check"
              viewBox="0 0 16 16"
              className="size-4"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: time(0.25), ease: EASE }}
            >
              <motion.path
                d="M3.5 8.5 6.5 11.5 12.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: time(0.35), delay: time(0.08), ease: EASE }}
              />
            </motion.svg>
          ) : (
            <motion.span
              key="number"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }}
              transition={{ duration: time(0.2), ease: EASE }}
            >
              {number}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {title}
      <AnimatePresence initial={false}>
        {done ? (
          <motion.span
            key="done"
            aria-hidden="true"
            className="text-sm font-medium text-fg-success"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: time(0.25), ease: EASE }}
          >
            {doneLabel}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </legend>
  );
}
