import type { CSSProperties } from "react";

const LAST_STEP = 8;

type RiseStyle = CSSProperties & { "--rise-step": number };

export function riseStyle(index: number): RiseStyle {
  return { "--rise-step": Math.min(index, LAST_STEP) };
}
