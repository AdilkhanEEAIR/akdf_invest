"use client";

import { Building2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DeadlineBadge, openStatuses, StatusBadge, type Application } from "@/entities/application";
import { UpdatedMark } from "@/shared/ui";
import { snapshotText } from "./format";

interface ApplicationCardHeaderProps {
  application: Application;
  currentUserId: string | null;
  now: Date;
  actions: ReactNode;
}

export function ApplicationCardHeader({
  application,
  currentUserId,
  now,
  actions,
}: ApplicationCardHeaderProps) {
  const t = useTranslations("widgets.application-card");
  const analyst = application.assigned_analyst_id;
  let assignment = t("unassigned");
  if (analyst && currentUserId === null) {
    assignment = t("assigned");
  } else if (analyst) {
    assignment = analyst === currentUserId ? t("assignedToYou") : t("assignedToOther");
  }
  const open = openStatuses.includes(application.status);

  return (
    <header className="flex flex-col gap-5 rounded-2xl border-2 border-line-card bg-surface p-6 shadow-sm">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <UpdatedMark value={application.status}>
            <StatusBadge status={application.status} />
          </UpdatedMark>
          {open ? <DeadlineBadge dueAt={application.decision_due_at} now={now} /> : null}
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-balance text-fg">
          {application.number ?? "—"} · {application.title ?? "—"}
        </h1>
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Building2 aria-hidden="true" className="size-4 shrink-0" />
          {snapshotText(application.company_snapshot, "legal_name")} · {assignment}
        </p>
      </div>
      {actions ? (
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">{actions}</div>
      ) : null}
    </header>
  );
}
