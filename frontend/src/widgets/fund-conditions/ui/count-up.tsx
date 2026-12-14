"use client";

import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import { INTRO_EASE } from "./use-intro";

export function CountUp({
  value,
  format,
  play,
  still,
}: {
  value: number;
  format: (value: number) => string;
  play: boolean;
  still: boolean;
}) {
  const amount = useMotionValue(0);
  const text = useTransform(amount, (latest) => format(Math.round(latest)));
  const started = useRef(false);

  useEffect(() => {
    if (still) {
      amount.jump(value);
      return undefined;
    }
    if (!play) {
      return undefined;
    }
    const duration = started.current ? 0.35 : 0.9;
    started.current = true;
    const controls = animate(amount, value, { duration, ease: INTRO_EASE });
    return () => {
      controls.stop();
    };
  }, [amount, value, play, still]);

  return (
    <>
      <motion.span aria-hidden="true">{text}</motion.span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}
