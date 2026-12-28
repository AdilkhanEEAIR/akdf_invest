"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  handleOpenQuestion,
  knowledgeKeys,
  useOpenQuestions,
  type OpenQuestion,
} from "@/entities/knowledge";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  Button,
  EmptyState,
  FormError,
  Mark,
  Pager,
  QueryState,
  surfaceClass,
  useErrorMessage,
} from "@/shared/ui";

export function OpenQuestions({ onWrite }: { onWrite: (question: OpenQuestion) => void }) {
  const t = useTranslations("pages.admin-knowledge");
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const questions = useOpenQuestions(page);
  const moment = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const dismiss = useMutation({
    mutationFn: handleOpenQuestion,
    onSuccess: () => {
      if (page > 1 && questions.data?.items.length === 1) {
        setPage(page - 1);
      }
      void queryClient.invalidateQueries({ queryKey: knowledgeKeys.questions() });
    },
  });

  return (
    <QueryState query={questions}>
      {({ items, total, page_size: size }) => {
        const pages = Math.max(Math.ceil(total / size), 1);
        return total === 0 ? (
          <EmptyState title={t("noQuestions")} description={t("noQuestionsHint")} />
        ) : (
          <div className="flex flex-col gap-5">
            <p className="text-fg-muted">{t("questionsLead")}</p>
            <FormError message={dismiss.error ? errorMessage(dismiss.error) : undefined} />
            <ul data-row="2" className="card-grid grid gap-5">
              {items.map((item) => (
                <li key={item.id} className={cn(surfaceClass, "flex flex-col")}>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-3 p-5 @min-[40rem]:p-6">
                    <p className="font-serif text-lg leading-7 font-semibold break-words whitespace-pre-line text-fg">
                      {item.question}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
                      <Mark tone="warning">
                        {t(item.rating === "down" ? "reasons.disliked" : "reasons.noAnswer")}
                      </Mark>
                      <time dateTime={item.created_at}>
                        {moment.format(new Date(item.created_at))}
                      </time>
                      <span>{t(`languages.${item.locale}`)}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 rounded-b-xl border-t border-line bg-page px-5 py-3.5 @min-[40rem]:px-6">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        onWrite(item);
                      }}
                    >
                      {t("write")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={t("dismissLabel", { question: item.question })}
                      loading={dismiss.isPending && dismiss.variables === item.id}
                      onClick={() => {
                        dismiss.mutate(item.id);
                      }}
                    >
                      {t("dismiss")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <Pager
              page={page}
              pages={pages}
              labels={{
                previous: t("previous"),
                next: t("next"),
                current: t("current", { page, pages }),
              }}
              onChange={setPage}
            />
          </div>
        );
      }}
    </QueryState>
  );
}
