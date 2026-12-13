import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { ForbiddenArt } from "./illustration";

interface ForbiddenStateProps {
  action?: ReactNode;
  className?: string;
}

export function ForbiddenState({ action, className }: ForbiddenStateProps) {
  const t = useTranslations("shared.states");

  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border-2 border-line-card bg-surface px-6 py-10 text-center shadow-sm",
        className,
      )}
    >
      <ForbiddenArt className="w-48" />
      <h1 className="text-2xl font-semibold tracking-tight text-fg">{t("forbiddenTitle")}</h1>
      <p className="max-w-md text-sm text-fg-muted">{t("forbiddenDescription")}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
