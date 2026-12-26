"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useArticles, type Article } from "@/entities/knowledge";
import { dayFormat } from "@/shared/lib";
import { Button, EmptyState, Mark, QueryState } from "@/shared/ui";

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
          <div className="flex flex-col gap-4">
            <div>{add}</div>
            <ul className="flex flex-col border-b border-line">
              {items.map((article) => {
                const { ru, ky, en } = article.texts;
                const title =
                  article.texts[locale].question || ru.question || ky.question || en.question;
                const state = stateOf(article);
                return (
                  <li
                    key={article.id}
                    className="grid gap-x-6 gap-y-2 border-t border-line py-4 @min-[40rem]:grid-cols-[minmax(0,1fr)_auto] @min-[40rem]:items-center"
                  >
                    <div className="flex min-w-0 flex-col items-start gap-1">
                      <button
                        type="button"
                        className="rounded-sm text-left font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                        onClick={() => {
                          onOpen(article);
                        }}
                      >
                        {title || t("untitled")}
                      </button>
                      <p className="text-sm break-words text-fg-muted">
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
                    <div className="justify-self-start">
                      <Mark tone={tones[state]}>{t(`states.${state}`)}</Mark>
                    </div>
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
