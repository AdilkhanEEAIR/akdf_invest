"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/shared/api";
import { cn } from "@/shared/lib";
import { Button } from "./button";
import { useErrorMessage } from "./use-error-message";

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  const t = useTranslations("shared.states");
  const errorMessage = useErrorMessage();
  const message = errorMessage(error);
  const requestId = isApiError(error) ? error.requestId : null;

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
