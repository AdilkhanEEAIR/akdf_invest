import { useLocale } from "next-intl";
import { getPathname } from "@/shared/i18n";

const CODE = /^[\w-]{16,100}$/;

export function useQuestionLink(): (code: string) => string {
  const locale = useLocale();
  return (code) =>
    `${window.location.origin}${getPathname({ href: "/questions", locale })}#${code}`;
}

export function questionCodeFrom(text: string): string | null {
  const code = text.trim().split("#").at(-1) ?? "";
  return CODE.test(code) ? code : null;
}
