"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/shared/api";
import { cn } from "@/shared/lib";
import { Button } from "./button";

const translatedErrorCodes = [
  "resource.not_found",
  "http.method_not_allowed",
  "http.error",
  "validation.failed",
  "internal.error",
  "network.unavailable",
  "response.invalid",
] as const;

type TranslatedErrorCode = (typeof translatedErrorCodes)[number];

function isTranslatedErrorCode(code: string): code is TranslatedErrorCode {
  return (translatedErrorCodes as readonly string[]).includes(code);
}

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  const t = useTranslations("shared.states");
  const tErrors = useTranslations("errors");

  let message = tErrors("unknown");
  let requestId: string | null = null;
  if (isApiError(error)) {
    message = isTranslatedErrorCode(error.code) ? tErrors(error.code) : error.message;
    requestId = error.requestId;
  }

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-2 rounded-lg border border-destructive/40 p-6 text-sm",
        className,
      )}
    >
      <p className="font-medium">{t("errorTitle")}</p>
      <p className="text-muted-foreground">{message}</p>
      {requestId ? (
        <p className="font-mono text-xs text-muted-foreground">{t("requestId", { requestId })}</p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}
