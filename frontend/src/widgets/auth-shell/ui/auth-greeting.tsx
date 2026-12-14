"use client";

import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

const greetings = [
  { lang: "az", text: "Xoş gəlmisiniz" },
  { lang: "ky", text: "Кош келиңиз" },
  { lang: "ru", text: "Добро пожаловать" },
  { lang: "en", text: "Welcome" },
] as const;

const HOLD_MS = 2130;
const EASE = [0.23, 1, 0.32, 1] as const;

function startIndex(locale: string) {
  const found = greetings.findIndex((greeting) => greeting.lang === locale);
  return found === -1 ? 0 : found;
}

export function AuthGreeting() {
  const locale = useLocale();
  const still = useReducedMotionConfig() === true;
  const [index, setIndex] = useState(() => startIndex(locale));

  useEffect(() => {
    if (still) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % greetings.length);
    }, HOLD_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [still]);

  const greeting = greetings[still ? startIndex(locale) : index] ?? greetings[0];

  return (
    <p
      aria-hidden="true"
      className="relative h-[1.2em] font-serif text-[2.75rem] leading-[1.2] font-semibold tracking-tight @min-[80rem]:text-[3.5rem]"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={greeting.lang}
          lang={greeting.lang}
          className="absolute inset-x-0 top-0 whitespace-nowrap"
          exit={{ opacity: 0, y: "-0.25em", transition: { duration: 0.25, ease: EASE } }}
        >
          {Array.from(greeting.text).map((letter, position) => (
            <motion.span
              key={position}
              className="inline-block"
              initial={{ opacity: 0, y: "0.35em", filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.5, delay: position * 0.03, ease: EASE }}
            >
              {letter === " " ? " " : letter}
            </motion.span>
          ))}
        </motion.span>
      </AnimatePresence>
    </p>
  );
}
