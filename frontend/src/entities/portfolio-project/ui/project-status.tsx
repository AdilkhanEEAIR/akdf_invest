import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { PortfolioProject } from "../model/schema";

export function ProjectStatus({ status }: { status: PortfolioProject["status"] }) {
  const t = useTranslations("entities.portfolio-project.statuses");

  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
        status === "active" ? "bg-success-soft text-fg-success" : "bg-sunken text-fg-muted",
      )}
    >
      {t(status)}
    </span>
  );
}
