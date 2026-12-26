import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { StaffPartner } from "../model/schema";

const tones = {
  applied: "info",
  accredited: "good",
  suspended: "warning",
  rejected: "none",
  expired: "warning",
} as const satisfies Record<StaffPartner["status"] | "expired", MarkTone>;

export function PartnerState({ partner }: { partner: StaffPartner }) {
  const t = useTranslations("entities.partner.states");
  const state = partner.expired ? "expired" : partner.status;
  return <Mark tone={tones[state]}>{t(state)}</Mark>;
}
