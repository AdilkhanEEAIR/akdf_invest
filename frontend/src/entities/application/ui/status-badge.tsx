import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { ApplicationStatus } from "../model/schema";

const tones: Record<ApplicationStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-sky-100 text-sky-900",
  prescreening: "bg-sky-100 text-sky-900",
  in_review: "bg-sky-100 text-sky-900",
  info_requested: "bg-amber-100 text-amber-900",
  committee: "bg-violet-100 text-violet-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-red-100 text-red-900",
  withdrawn: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const t = useTranslations("entities.application.status");

  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", tones[status])}>
      {t(status)}
    </span>
  );
}
