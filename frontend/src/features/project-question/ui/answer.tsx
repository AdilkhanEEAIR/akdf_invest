"use client";

import { useLocale, useTranslations } from "next-intl";
import { pageUrl } from "@/entities/document";
import { viewedPages, type ProjectQuestion } from "@/entities/project-question";
import { cn, dateTimeFormat } from "@/shared/lib";
import { insetClass } from "@/shared/ui";

type Statement = ProjectQuestion["statements"][number];

function Source({ statement }: { statement: Statement }) {
  const t = useTranslations("features.project-question");
  const label = t("source", { name: statement.document_name, page: statement.page });

  if (!statement.is_current) {
    return (
      <span className="text-xs text-fg-muted">
        {label} · {t("replaced")}
      </span>
    );
  }
  return (
    <a
      href={pageUrl(statement.document_id, statement.page)}
      target="_blank"
      rel="noreferrer"
      className="w-fit text-xs font-medium break-all text-fg-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
    >
      {label}
      <span className="sr-only"> {t("newTab")}</span>
    </a>
  );
}

function NothingFound({ item }: { item: ProjectQuestion }) {
  const t = useTranslations("features.project-question");

  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <p className="text-fg">{t(item.hidden > 0 ? "hidden" : "notFound")}</p>
      <p className="text-fg-muted">
        {t("viewed", {
          pages: viewedPages(item.viewed)
            .map(({ name, pages }) => t("viewedDocument", { name, pages: pages.join(", ") }))
            .join("; "),
        })}
      </p>
      {item.unread.length > 0 ? (
        <p className="text-fg-muted">{t("unread", { names: item.unread.join(", ") })}</p>
      ) : null}
    </div>
  );
}

export function Answer({ item }: { item: ProjectQuestion }) {
  const locale = useLocale();
  const moment = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <li className={cn(insetClass, "flex flex-col gap-4")}>
      <div className="flex flex-col gap-0.5">
        <h3 className="font-semibold break-words text-fg">{item.question}</h3>
        <p className="text-xs text-fg-muted">
          {item.author_name} ·{" "}
          <time dateTime={item.created_at}>{moment.format(new Date(item.created_at))}</time>
        </p>
      </div>
      {item.statements.length === 0 ? (
        <NothingFound item={item} />
      ) : (
        <ul className="flex flex-col gap-4">
          {item.statements.map((statement) => (
            <li
              key={`${statement.document_id}-${String(statement.page)}-${statement.quote}`}
              className="flex flex-col gap-1.5"
            >
              {statement.text ? <p className="text-sm text-fg">{statement.text}</p> : null}
              <blockquote className="rounded-lg bg-surface px-4 py-3 text-sm break-words text-fg-muted shadow-xs">
                «{statement.quote}»
              </blockquote>
              <Source statement={statement} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
