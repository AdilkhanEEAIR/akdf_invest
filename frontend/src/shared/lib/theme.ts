export const THEME_COOKIE = "theme";
export const themeChoices = ["light", "dark", "system"] as const;
export type ThemeChoice = (typeof themeChoices)[number];

const YEAR_SECONDS = 60 * 60 * 24 * 365;

export function parseTheme(value: string | undefined): ThemeChoice {
  return themeChoices.find((choice) => choice === value) ?? "system";
}

export function themeAttribute(choice: ThemeChoice): "light" | "dark" | undefined {
  return choice === "system" ? undefined : choice;
}

export function readThemeCookie(cookie: string): ThemeChoice {
  const pair = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${THEME_COOKIE}=`));
  return parseTheme(pair?.slice(THEME_COOKIE.length + 1));
}

export function applyTheme(choice: ThemeChoice, root: HTMLElement = document.documentElement) {
  const attribute = themeAttribute(choice);
  if (attribute) {
    root.setAttribute("data-theme", attribute);
  } else {
    root.removeAttribute("data-theme");
  }
  document.cookie = `${THEME_COOKIE}=${choice}; path=/; max-age=${String(YEAR_SECONDS)}; samesite=lax`;
}
