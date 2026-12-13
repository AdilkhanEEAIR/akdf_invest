type Bezier = [number, number, number, number];

export const duration = {
  instant: 0,
  fast: 0.12,
  base: 0.18,
  medium: 0.24,
  slow: 0.45,
} as const;

const easeOut: Bezier = [0.23, 1, 0.32, 1];
const easeInOut: Bezier = [0.77, 0, 0.175, 1];
const easeDrawer: Bezier = [0.32, 0.72, 0, 1];

export const ease = {
  out: easeOut,
  inOut: easeInOut,
  drawer: easeDrawer,
} as const;

export function exitDuration(enter: number): number {
  return Math.round(enter * 0.7 * 1000) / 1000;
}
