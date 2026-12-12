"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import type { ApplicationListItem } from "../model/schema";
import { StatusBadge } from "./status-badge";

export function applicationHref(item: Pick<ApplicationListItem, "id" | "status">): string {
  return item.status === "draft"
    ? `/applicant/applications/${item.id}/edit`
    : `/applicant/applications/${item.id}`;
}

export function ApplicationList({ items }: { items: ApplicationListItem[] }) {
  const t = useTranslations("entities.application.list");
  const locale = useLocale();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const day = (value: string | null) => (value ? date.format(new Date(value)) : "—");

  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.id} className="rounded-lg border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href={applicationHref(item)}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              {item.number ?? t("draft")} · {item.title ?? t("untitled")}
            </Link>
            <StatusBadge status={item.status} />
          </div>
          <dl className="mt-2 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
            <div>
              <dt className="inline">{t("submittedAt")}: </dt>
              <dd className="inline text-foreground">{day(item.submitted_at)}</dd>
            </div>
            <div>
              <dt className="inline">{t("decisionDueAt")}: </dt>
              <dd className="inline text-foreground">{day(item.decision_due_at)}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}
