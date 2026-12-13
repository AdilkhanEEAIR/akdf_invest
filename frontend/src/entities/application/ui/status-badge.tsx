import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { ApplicationStatus } from "../model/schema";

const tones: Record<ApplicationStatus, string> = {
  draft: "bg-sunken text-fg-muted",
  submitted: "bg-info-soft text-fg-info",
  prescreening: "bg-info-soft text-fg-info",
  in_review: "bg-brand-soft text-fg-brand",
  info_requested: "bg-warning-soft text-fg-warning",
  committee: "bg-brand text-fg-on-brand",
  approved: "bg-success-soft text-fg-success",
  rejected: "bg-danger-soft text-fg-danger",
  withdrawn: "bg-sunken text-fg-muted",
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const t = useTranslations("entities.application.status");

  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[status],
      )}
    >
      {t(status)}
    </span>
  );
}
