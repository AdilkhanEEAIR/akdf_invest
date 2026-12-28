export const SESSION_IDLE_MS = 60 * 60 * 1000;

const STORAGE_KEY = "akdf-last-activity";

let remembered: number | null = null;

export function markActivity(now = Date.now()) {
  remembered = now;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(now));
  } catch {
    return;
  }
}

function storedActivity(): number | null {
  try {
    const value = Number(window.localStorage.getItem(STORAGE_KEY));
    return value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function lastActivity(now = Date.now()): number {
  const known = storedActivity() ?? remembered;
  if (known === null) {
    markActivity(now);
    return now;
  }
  return known;
}
