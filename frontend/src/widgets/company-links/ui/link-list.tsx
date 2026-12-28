"use client";

import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { MatchMark, useRelationText, type LinkItem } from "@/entities/company-link";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { insetClass } from "@/shared/ui";

interface LinkListProps {
  items: LinkItem[];
  label: string;
  applicationHref: (id: string) => string;
  actions?: (item: LinkItem) => ReactNode;
}

export function LinkList({ items, label, applicationHref, actions }: LinkListProps) {
  const t = useTranslations("widgets.company-links");
  const describe = useRelationText();

  return (
    <ul aria-label={label} className="flex flex-col gap-3">
      {items.map((item) => (
        <li
          key={`${item.participant.id}-${item.other.id}-${item.other.name}`}
          className={cn(insetClass, "flex flex-col gap-4 text-sm")}
        >
          <div className="grid items-center gap-3 @min-[40rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-0.5 self-stretch rounded-lg bg-surface p-3 shadow-xs">
              <p className="font-semibold break-words text-fg">{item.participant.name}</p>
              <p className="break-words text-fg-muted">
                {describe(item.participant.relations) || t("applicant")}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="grid size-8 place-items-center justify-self-center rounded-full bg-brand text-fg-on-brand"
            >
              <Link2 className="size-4" />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5 self-stretch rounded-lg bg-surface p-3 shadow-xs">
              <p className="font-semibold break-words text-fg">{item.other.name}</p>
              <p className="break-words text-fg-muted">
                {describe(item.other.relations) || t("alsoApplied")}
              </p>
              {item.other.application ? (
                <Link
                  href={applicationHref(item.other.application.id)}
                  className="w-fit max-w-full break-words text-fg-brand underline underline-offset-4"
                >
                  {[item.other.application.title ?? t("untitled"), item.other.application.number]
                    .filter(Boolean)
                    .join(", ")}
                </Link>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <MatchMark item={item} />
            {item.decided_by ? (
              <span className="text-fg-muted">{t("decidedBy", { name: item.decided_by })}</span>
            ) : null}
            {actions?.(item)}
          </div>
        </li>
      ))}
    </ul>
  );
}
