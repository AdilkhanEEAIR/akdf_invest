import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";

interface ForbiddenStateProps {
  action?: ReactNode;
  className?: string;
}

export function ForbiddenState({ action, className }: ForbiddenStateProps) {
  const t = useTranslations("shared.states");

  return (
    <div className={cn("flex flex-col items-start gap-2 rounded-lg border p-6", className)}>
      <h1 className="text-xl font-semibold tracking-tight">{t("forbiddenTitle")}</h1>
      <p className="text-sm text-muted-foreground">{t("forbiddenDescription")}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
