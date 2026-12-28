import { useTranslations } from "next-intl";
import { Mark } from "@/shared/ui";
import type { PortfolioProject } from "../model/schema";

export function ProjectStatus({
  status,
  inverse = false,
}: {
  status: PortfolioProject["status"];
  inverse?: boolean;
}) {
  const t = useTranslations("entities.portfolio-project.statuses");

  return (
    <Mark tone={status === "active" ? "info" : "good"} inverse={inverse}>
      {t(status)}
    </Mark>
  );
}
