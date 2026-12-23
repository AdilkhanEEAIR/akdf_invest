export const NAV_COOKIE = "cabinet-nav";
export type NavMode = "auto" | "wide" | "narrow";

const YEAR_SECONDS = 60 * 60 * 24 * 365;

export function parseNavMode(value: string | undefined): NavMode {
  return value === "wide" || value === "narrow" ? value : "auto";
}

export function saveNavMode(mode: NavMode) {
  document.cookie = `${NAV_COOKIE}=${mode}; path=/; max-age=${String(YEAR_SECONDS)}; samesite=lax`;
}
