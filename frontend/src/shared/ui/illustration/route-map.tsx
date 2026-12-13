"use client";

import { motion, useReducedMotionConfig } from "motion/react";
import { useId } from "react";
import { cn, duration, ease } from "@/shared/lib";
import { INDEX_CONTOURS, MINOR_CONTOURS, ROUTE_PATH } from "./route-map-paths";

const WAYPOINTS = [
  { x: 95, y: 422, dx: 16, dy: 5 },
  { x: 214, y: 322, dx: 16, dy: 5 },
  { x: 322, y: 250, dx: 16, dy: 5 },
  { x: 440, y: 152, dx: 16, dy: -22 },
] as const;

const DRAW_SECONDS = 0.9;
const STEP_DELAY = 0.08;

interface RouteMapProps {
  labels: readonly [string, string, string, string];
  scale: string;
  north: string;
  className?: string;
}

export function RouteMap({ labels, scale, north, className }: RouteMapProps) {
  const maskId = useId();
  const reduce = useReducedMotionConfig() === true;

  return (
    <svg
      data-illustration=""
      viewBox="0 0 640 480"
      fill="none"
      aria-hidden="true"
      className={cn("h-auto w-full", className)}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <motion.path
            d={ROUTE_PATH}
            stroke="#fff"
            strokeWidth={8}
            strokeLinecap="round"
            initial={{ pathLength: reduce ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: reduce ? 0 : DRAW_SECONDS, ease: ease.inOut }}
          />
        </mask>
      </defs>
      <g stroke="var(--text-on-inverse-muted)" strokeLinecap="round">
        {MINOR_CONTOURS.map((d) => (
          <path key={d} d={d} strokeWidth={1} opacity={0.24} />
        ))}
        {INDEX_CONTOURS.map((d) => (
          <path key={d} d={d} strokeWidth={1.6} opacity={0.5} />
        ))}
      </g>
      <path
        d={ROUTE_PATH}
        mask={`url(#${maskId})`}
        stroke="var(--bg-highlight)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray="1 8"
      />
      {WAYPOINTS.map((point, index) => (
        <motion.g
          key={labels[index]}
          initial={{ opacity: reduce ? 1 : 0, scale: reduce ? 1 : 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{
            duration: reduce ? 0 : duration.fast,
            delay: reduce
              ? 0
              : DRAW_SECONDS * ((index + 1) / WAYPOINTS.length) + index * STEP_DELAY,
            ease: ease.out,
          }}
          style={{ transformOrigin: `${String(point.x)}px ${String(point.y)}px` }}
        >
          <circle
            cx={point.x}
            cy={point.y}
            r={11}
            fill="var(--bg-inverse)"
            stroke="var(--bg-highlight)"
            strokeWidth={2.5}
          />
          <text
            x={point.x}
            y={point.y + 4}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill="var(--text-highlight)"
          >
            {index + 1}
          </text>
          <text
            x={point.x + point.dx}
            y={point.y + point.dy}
            fontSize={13}
            fontWeight={500}
            fill="var(--text-on-inverse)"
          >
            {labels[index]}
          </text>
        </motion.g>
      ))}
      <path d="M442 150V104" stroke="var(--bg-highlight)" strokeWidth={2} strokeLinecap="round" />
      <path d="M442 105h16l-4 5 4 5h-16Z" fill="var(--bg-highlight)" />
      <g stroke="var(--text-on-inverse-muted)" opacity={0.7}>
        <path d="M541 452v8M541 460h40M581 452v8M581 460h40M621 452v8" strokeWidth={1.2} />
        <path d="M541 460h40" strokeWidth={3} />
        <path d="M608 36 L603 50 L608 46 L613 50 Z" strokeWidth={1.2} strokeLinejoin="round" />
      </g>
      <g fill="var(--text-on-inverse-muted)" opacity={0.7} fontSize={11}>
        <text x={538} y={444}>
          {scale}
        </text>
        <text x={604} y={30} fontWeight={600}>
          {north}
        </text>
      </g>
    </svg>
  );
}
