"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useArticles, type Article } from "@/entities/knowledge";
import { cn, dayFormat } from "@/shared/lib";
import {
  Button,
  coverLinkClass,
  EmptyState,
  liftClass,
  Mark,
  QueryState,
  riseStyle,
  surfaceClass,
} from "@/shared/ui";

function stateOf(article: Article): "overdue" | "draft" | "published" {
  return article.is_overdue ? "overdue" : article.status;
}

const tones = { overdue: "warning", draft: "none", published: "good" } as const;

export function ArticleList({ onOpen }: { onOpen: (article: Article | null) => void }) {
  const t = useTranslations("pages.admin-knowledge");
  const locale = useLocale();
  const articles = useArticles();
  const day = dayFormat(locale, { day: "numeric", month: "short", year: "numeric" });
  const add = (
    <Button
      type="button"
      className="w-full @min-[40rem]:w-auto"
      onClick={() => {
        onOpen(null);
      }}
    >
      <Plus aria-hidden="true" />
      {t("add")}
    </Button>
  );

  return (
    <QueryState query={articles}>
      {(items) =>
        items.length === 0 ? (
          <EmptyState title={t("empty")} description={t("emptyHint")} action={add} />
        ) : (
          <div className="flex flex-col gap-5">
            <div>{add}</div>
            <ul data-row="2" className="card-grid grid gap-5">
              {items.map((article, index) => {
                const { ru, ky, en } = article.texts;
                const title =
                  article.texts[locale].question || ru.question || ky.question || en.question;
                const state = stateOf(article);
                return (
                  <li key={article.id} className="rise flex" style={riseStyle(index)}>
                    <article
                      className={cn(surfaceClass, liftClass, "relative flex w-full flex-col")}
                    >
                      <div className="flex flex-1 flex-col gap-3 p-5 @min-[40rem]:p-6">
                        <h2>
                          <button
                            type="button"
                            className={cn(
                              coverLinkClass,
                              "cursor-pointer text-left font-serif text-lg leading-7 font-semibold break-words text-fg",
                            )}
                            onClick={() => {
                              onOpen(article);
                            }}
                          >
                            {title || t("untitled")}
                          </button>
                        </h2>
                        {article.texts[locale].answer ? (
                          <p className="line-clamp-2 text-sm break-words text-fg-muted">
                            {article.texts[locale].answer}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-b-xl border-t border-line bg-page px-5 py-3.5 text-sm @min-[40rem]:px-6">
                        <Mark tone={tones[state]}>{t(`states.${state}`)}</Mark>
                        <p className="min-w-0 break-words text-fg-muted">
                          {[
                            article.source_title || t("noSource"),
                            article.checked_on
                              ? t("checked", { date: day(article.checked_on) })
                              : null,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          </div>
        )
      }
    </QueryState>
  );
}
