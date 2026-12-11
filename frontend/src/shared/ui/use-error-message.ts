"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/shared/api";

const translatedErrorCodes = [
  "resource.not_found",
  "resource.conflict",
  "http.method_not_allowed",
  "http.error",
  "validation.failed",
  "internal.error",
  "network.unavailable",
  "response.invalid",
  "auth.invalid_credentials",
  "auth.account_disabled",
  "auth.unauthenticated",
  "auth.forbidden",
  "auth.csrf_failed",
  "rate_limit.exceeded",
] as const;

type TranslatedErrorCode = (typeof translatedErrorCodes)[number];

function isTranslatedErrorCode(code: string): code is TranslatedErrorCode {
  return (translatedErrorCodes as readonly string[]).includes(code);
}

export function useErrorMessage(): (error: unknown) => string {
  const t = useTranslations("errors");

  return (error: unknown) => {
    if (!isApiError(error)) {
      return t("unknown");
    }
    return isTranslatedErrorCode(error.code) ? t(error.code) : error.message;
  };
}
