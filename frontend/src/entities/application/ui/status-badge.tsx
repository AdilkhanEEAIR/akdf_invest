import { useTranslations } from "next-intl";
import { Mark, type GlyphState, type MarkTone } from "@/shared/ui";
import type { ApplicationStatus } from "../model/schema";

const looks: Record<ApplicationStatus, { tone: MarkTone; state: GlyphState }> = {
  draft: { tone: "none", state: 0 },
  submitted: { tone: "info", state: 0.25 },
  prescreening: { tone: "info", state: 0.25 },
  in_review: { tone: "info", state: 0.5 },
  info_requested: { tone: "warning", state: "attention" },
  committee: { tone: "info", state: 0.75 },
  approved: { tone: "good", state: "done" },
  rejected: { tone: "bad", state: "failed" },
  withdrawn: { tone: "none", state: "failed" },
};

export function StatusBadge({
  status,
  inverse = false,
}: {
  status: ApplicationStatus;
  inverse?: boolean;
}) {
  const t = useTranslations("entities.application.status");
  const { tone, state } = looks[status];

  return (
    <Mark tone={tone} state={state} status={status} inverse={inverse} className="whitespace-nowrap">
      {t(status)}
    </Mark>
  );
}
