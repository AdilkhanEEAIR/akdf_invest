"use client";

import { Files, History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { StatusBadge, useRelated, type RelatedItem } from "@/entities/application";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { ErrorState, insetClass, Panel, Skeleton } from "@/shared/ui";
import { formatters } from "./format";

export const RELATED_ID = "related";

export function RelatedApplications({ applicationId }: { applicationId: string }) {
  const t = useTranslations("widgets.application-card.related");
  const locale = useLocale();
  const related = useRelated(applicationId, locale);

  if (related.isPending) {
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }
  if (related.isError) {
    return (
      <ErrorState
        error={related.error}
        onRetry={() => {
          void related.refetch();
        }}
      />
    );
  }
  const { same_company: earlier, similar } = related.data;
  if (earlier.length === 0 && similar.length === 0) {
    return null;
  }

  const outcome = (item: RelatedItem) => {
    if (item.refusal_reasons.length > 0) {
      return t("refused", { reasons: item.refusal_reasons.join("; ") });
    }
    return item.approved_amount === null
      ? null
      : t("approved", { amount: formatters(locale).money(item.approved_amount) });
  };
  const likeness = (item: RelatedItem) => {
    const base = t(item.same_region ? "sectorAndRegion" : "sector");
    return item.amount_difference_percent === null
      ? base
      : t("withAmount", { base, percent: item.amount_difference_percent });
  };

  return (
    <div id={RELATED_ID} className="flex scroll-mt-24 flex-col gap-4">
      {earlier.length > 0 ? (
        <RelatedList title={t("sameCompany")} items={earlier} note={outcome} />
      ) : null}
      {similar.length > 0 ? (
        <RelatedList title={t("similar")} items={similar} note={likeness} company />
      ) : null}
    </div>
  );
}

interface RelatedListProps {
  title: string;
  items: RelatedItem[];
  note: (item: RelatedItem) => string | null;
  company?: boolean;
}

function RelatedList({ title, items, note, company = false }: RelatedListProps) {
  const t = useTranslations("widgets.application-card.related");
  const format = formatters(useLocale());
  const id = useId();

  return (
    <Panel id={id} title={title} icon={company ? Files : History} count={items.length}>
      <ul aria-label={title} className="flex flex-col gap-3">
        {items.map((item) => {
          const text = note(item);
          return (
            <li
              key={item.id}
              className={cn(
                insetClass,
                "flex flex-col gap-x-6 gap-y-3 text-sm transition-colors duration-(--duration-fast) hover:border-line-brand/45 @min-[48rem]:flex-row @min-[48rem]:items-center",
              )}
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link
                  href={`/analyst/applications/${item.id}`}
                  className="w-fit max-w-full text-base font-semibold break-words text-fg underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:text-fg-brand hover:decoration-current"
                >
                  {item.title ?? t("untitled")}
                </Link>
                {text ? <p className="text-fg-muted">{text}</p> : null}
                <p className="text-xs text-fg-muted">
                  {[item.number, company ? item.organization_name : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <StatusBadge status={item.status} />
                <span className="font-semibold text-fg tabular-nums">
                  {format.money(item.requested_amount)}
                </span>
                {item.submitted_at ? (
                  <span className="text-fg-muted tabular-nums">
                    {t("submitted", { date: format.short(item.submitted_at) })}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
