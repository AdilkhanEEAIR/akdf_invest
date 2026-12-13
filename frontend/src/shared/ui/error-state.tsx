"use client";

import { useTranslations } from "next-intl";
import { isApiError } from "@/shared/api";
import { cn } from "@/shared/lib";
import { Button } from "./button";
import { LoadFailedArt } from "./illustration";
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
        "flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-fg-danger/30 px-6 py-8 text-center text-sm",
        className,
      )}
    >
      <LoadFailedArt className="w-44" />
      <p className="text-base font-semibold text-fg">{t("errorTitle")}</p>
      <p className="max-w-md text-fg-muted">{message}</p>
      {requestId ? (
        <p className="font-mono text-xs text-fg-muted">{t("requestId", { requestId })}</p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}
