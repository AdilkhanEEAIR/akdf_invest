import {
  Check,
  CircleHelp,
  Clock,
  PencilLine,
  Search,
  Undo2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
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

const icons: Record<ApplicationStatus, LucideIcon> = {
  draft: PencilLine,
  submitted: Clock,
  prescreening: Clock,
  in_review: Search,
  info_requested: CircleHelp,
  committee: Users,
  approved: Check,
  rejected: X,
  withdrawn: Undo2,
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const t = useTranslations("entities.application.status");
  const Icon = icons[status];

  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-xs font-medium whitespace-nowrap",
        tones[status],
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {t(status)}
    </span>
  );
}
