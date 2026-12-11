import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["ru", "ky", "en"],
  defaultLocale: "ru",
  localePrefix: "always",
  localeCookie: {
    maxAge: 60 * 60 * 24 * 365,
  },
});
