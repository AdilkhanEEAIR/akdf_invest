import { z } from "zod";

export const A11Y_COOKIE = "a11y";
export const a11yOptions = {
  size: ["100", "150", "200"],
  scheme: ["default", "bw", "wb", "blue", "beige", "green"],
  spacing: ["normal", "wide", "wider"],
  font: ["sans", "serif"],
  images: ["show", "gray", "hide"],
  motion: ["on", "off"],
} as const;

export const a11ySchema = z.object({
  size: z.enum(a11yOptions.size),
  scheme: z.enum(a11yOptions.scheme),
  spacing: z.enum(a11yOptions.spacing),
  font: z.enum(a11yOptions.font),
  images: z.enum(a11yOptions.images),
  motion: z.enum(a11yOptions.motion),
});

export type A11ySettings = z.infer<typeof a11ySchema>;
export type A11yGroup = keyof A11ySettings;

export const a11yDefaults: A11ySettings = {
  size: "100",
  scheme: "default",
  spacing: "normal",
  font: "sans",
  images: "show",
  motion: "on",
};

export const a11yGroups = [
  "size",
  "scheme",
  "spacing",
  "font",
  "images",
  "motion",
] as const satisfies readonly A11yGroup[];
const groups = a11yGroups;
const YEAR_SECONDS = 60 * 60 * 24 * 365;

function decode(raw: string): unknown {
  try {
    return JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
}

export function parseA11y(raw: string | undefined): A11ySettings | null {
  if (!raw) {
    return null;
  }
  const parsed = a11ySchema.safeParse(decode(raw));
  return parsed.success ? parsed.data : null;
}

export function withA11yOption(
  settings: A11ySettings,
  group: A11yGroup,
  option: string,
): A11ySettings {
  const parsed = a11ySchema.safeParse({ ...settings, [group]: option });
  return parsed.success ? parsed.data : settings;
}

export function isA11yScheme(value: string): value is A11ySettings["scheme"] {
  return a11yOptions.scheme.some((scheme) => scheme === value);
}

export function isA11yActive(settings: A11ySettings | null): boolean {
  return settings !== null && groups.some((group) => settings[group] !== a11yDefaults[group]);
}

export function a11yAttributes(settings: A11ySettings | null): Record<string, string> {
  if (!settings) {
    return {};
  }
  return Object.fromEntries(
    groups
      .filter((group) => settings[group] !== a11yDefaults[group])
      .map((group) => [`data-a11y-${group}`, settings[group]]),
  );
}

export function readA11yCookie(cookie: string): A11ySettings | null {
  const pair = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${A11Y_COOKIE}=`));
  return parseA11y(pair?.slice(A11Y_COOKIE.length + 1));
}

export function applyA11y(
  settings: A11ySettings | null,
  root: HTMLElement = document.documentElement,
) {
  const attributes = a11yAttributes(settings);
  for (const group of groups) {
    const value = attributes[`data-a11y-${group}`];
    if (value) {
      root.setAttribute(`data-a11y-${group}`, value);
    } else {
      root.removeAttribute(`data-a11y-${group}`);
    }
  }
  document.cookie = isA11yActive(settings)
    ? `${A11Y_COOKIE}=${encodeURIComponent(JSON.stringify(settings))}; path=/; max-age=${String(YEAR_SECONDS)}; samesite=lax`
    : `${A11Y_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
