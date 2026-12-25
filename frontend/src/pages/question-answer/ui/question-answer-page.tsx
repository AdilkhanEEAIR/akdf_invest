"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { QuestionRecord, useQuestionByCode } from "@/entities/support-question";
import { isApiError } from "@/shared/api";
import { EmptyState, ErrorState, LoadingState } from "@/shared/ui";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
  };
}

function useLinkCode(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
}

function Answer({ code }: { code: string }) {
  const t = useTranslations("pages.question-answer");
  const question = useQuestionByCode(code);

  if (code === "") {
    return <EmptyState title={t("incomplete")} description={t("incompleteHint")} />;
  }
  if (question.isPending) {
    return <LoadingState rows={2} />;
  }
  if (question.isError) {
    return isApiError(question.error) && question.error.status === 404 ? (
      <EmptyState title={t("missing")} description={t("missingHint")} />
    ) : (
      <ErrorState
        error={question.error}
        onRetry={() => {
          void question.refetch();
        }}
      />
    );
  }
  return (
    <div className="rounded-xl border-2 border-line-card bg-surface p-6 shadow-sm">
      <QuestionRecord record={question.data} waiting={t("waiting")} />
    </div>
  );
}

export function QuestionAnswerPage() {
  const t = useTranslations("pages.question-answer");
  const code = useLinkCode();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-12 @min-[40rem]:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-fg @min-[40rem]:text-4xl">
          {t("title")}
        </h1>
        <p className="text-fg-muted">{t("lead")}</p>
      </header>
      {code === null ? <LoadingState rows={2} /> : <Answer code={code} />}
    </main>
  );
}
