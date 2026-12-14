"use client";

import { motion, useReducedMotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { cn } from "@/shared/lib";
import { Logo } from "../../logo";
import type { PointerState } from "./particle-scene";
import { MERGE_START, WORLD_WIDTH } from "./shapes";

const ParticleScene = dynamic(() => import("./particle-scene"), { ssr: false });

const SMALL_SCREEN = 640;
const LABEL_FADE = 0.95;
const LABEL_TIMES = [0, 0.42, 0.76, 1];

interface ParticleBridgeProps {
  labels: readonly [string, string];
  className?: string;
}

export function ParticleBridge({ labels, className }: ParticleBridgeProps) {
  const still = useReducedMotionConfig() === true;
  const frame = useRef<HTMLDivElement>(null);
  const pointer = useRef<PointerState>({ x: 0, y: 0, active: false });
  const [visible, setVisible] = useState(false);
  const [started, setStarted] = useState(false);
  const [count, setCount] = useState(2400);

  useEffect(() => {
    const element = frame.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setVisible(entry.isIntersecting);
        setCount(entry.boundingClientRect.width < SMALL_SCREEN ? 1200 : 2400);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") {
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const height = (WORLD_WIDTH * box.height) / box.width;
    pointer.current = {
      x: ((event.clientX - box.left) / box.width - 0.5) * WORLD_WIDTH,
      y: -((event.clientY - box.top) / box.height - 0.5) * height,
      active: true,
    };
  };

  return (
    <div
      ref={frame}
      data-illustration=""
      aria-hidden="true"
      onPointerMove={move}
      onPointerLeave={() => {
        pointer.current = { ...pointer.current, active: false };
      }}
      className={cn("relative aspect-[4/3] w-full", className)}
    >
      {visible || started ? (
        <ParticleScene
          count={count}
          still={still}
          running={visible}
          pointer={pointer}
          onStart={() => {
            setStarted(true);
          }}
          fallback={
            <div className="flex h-full items-center justify-center">
              <Logo tone="inverse" className="h-24" />
            </div>
          }
        />
      ) : null}
      {still || !started
        ? null
        : labels.map((label, index) => (
            <motion.span
              key={label}
              className="pointer-events-none absolute bottom-[14%] -translate-x-1/2 text-sm font-medium tracking-wide text-fg-on-inverse-muted"
              style={{ left: index === 0 ? "26%" : "72%" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 1, 0] }}
              transition={{
                duration: MERGE_START + LABEL_FADE,
                times: LABEL_TIMES,
                ease: "easeOut",
              }}
            >
              {label}
            </motion.span>
          ))}
    </div>
  );
}
