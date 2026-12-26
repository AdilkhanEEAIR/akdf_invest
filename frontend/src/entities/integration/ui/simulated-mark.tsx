import { useTranslations } from "next-intl";
import { Mark } from "@/shared/ui";

export function SimulatedMark() {
  const t = useTranslations("entities.integration");
  return <Mark tone="warning">{t("simulated")}</Mark>;
}
