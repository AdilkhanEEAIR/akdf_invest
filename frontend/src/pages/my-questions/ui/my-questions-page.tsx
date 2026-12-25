"use client";

import { useTranslations } from "next-intl";
import { QuestionRecord, useMyQuestions } from "@/entities/support-question";
import { openAssistant } from "@/features/assistant-chat";
import { Breadcrumbs, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "@/shared/ui";

function Questions() {
  const t = useTranslations("pages.my-questions");
  const questions = useMyQuestions();

  if (questions.isPending) {
    return <LoadingState rows={3} />;
  }
  if (questions.isError) {
    return (
      <ErrorState
        error={questions.error}
        onRetry={() => {
          void questions.refetch();
        }}
      />
    );
  }
  if (questions.data.length === 0) {
    return (
      <EmptyState
        title={t("empty")}
        description={t("emptyHint")}
        action={
          <Button
            type="button"
            variant="outline"
            onClick={(event) => {
              openAssistant(event.currentTarget);
            }}
          >
            {t("openAssistant")}
          </Button>
        }
      />
    );
  }
  return (
    <ul className="flex flex-col gap-4">
      {questions.data.map((question) => (
        <li
          key={question.id}
          className="rounded-xl border-2 border-line-card bg-surface p-5 shadow-sm"
        >
          <QuestionRecord record={question} waiting={t("waiting")} />
        </li>
      ))}
    </ul>
  );
}

export function MyQuestionsPage() {
  const t = useTranslations("pages.my-questions");

  return (
    <div className="flex max-w-[47.5rem] flex-col gap-6">
      <PageHeader
        breadcrumbs={
          <Breadcrumbs items={[{ label: t("back"), href: "/applicant" }]} current={t("title")} />
        }
        title={t("title")}
        description={t("lead")}
      />
      <Questions />
    </div>
  );
}
