"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DeadlineBadge, openStatuses, StatusBadge, type Application } from "@/entities/application";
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
    <header className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">
          {application.number ?? "—"} · {application.title ?? "—"}
        </h1>
        <StatusBadge status={application.status} />
        {open ? <DeadlineBadge dueAt={application.decision_due_at} now={now} /> : null}
      </div>
      <p className="text-sm text-muted-foreground">
        {snapshotText(application.company_snapshot, "legal_name")} · {assignment}
      </p>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </header>
  );
}
