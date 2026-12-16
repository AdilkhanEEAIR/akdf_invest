"use client";

import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { UpdatedMark } from "@/shared/ui";
import type { ApplicationListItem } from "../model/schema";
import { StatusBadge } from "./status-badge";
import { dateTimeFormat } from "@/shared/lib";

export function applicationHref(item: Pick<ApplicationListItem, "id" | "status">): string {
  return item.status === "draft"
    ? `/applicant/applications/${item.id}/edit`
    : `/applicant/applications/${item.id}`;
}

export function ApplicationList({ items }: { items: ApplicationListItem[] }) {
  const t = useTranslations("entities.application.list");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { dateStyle: "medium" });
  const day = (value: string | null) => (value ? date.format(new Date(value)) : "—");

  return (
    <ul className="grid gap-4 @min-[48rem]:grid-cols-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="group relative flex flex-col gap-4 rounded-xl border-2 border-line-card bg-surface p-5 shadow-xs transition-[box-shadow,border-color] duration-(--duration-fast) ease-out hover:border-line-brand-soft hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <Link
              href={applicationHref(item)}
              className="font-semibold text-fg after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-line-brand"
            >
              {item.number ?? t("draft")} · {item.title ?? t("untitled")}
            </Link>
            <ArrowUpRight
              aria-hidden="true"
              className="size-5 shrink-0 text-fg-muted transition-colors duration-(--duration-fast) group-hover:text-fg-brand"
            />
          </div>
          <UpdatedMark value={item.status} className="self-start">
            <StatusBadge status={item.status} />
          </UpdatedMark>
          <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm">
            <div className="flex flex-col gap-0.5">
              <dt className="text-fg-muted">{t("submittedAt")}</dt>
              <dd className="font-medium text-fg tabular-nums">{day(item.submitted_at)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-fg-muted">{t("decisionDueAt")}</dt>
              <dd className="font-medium text-fg tabular-nums">{day(item.decision_due_at)}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}
