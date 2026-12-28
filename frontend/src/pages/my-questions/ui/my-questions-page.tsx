"use client";

import { useTranslations } from "next-intl";
import { QuestionRecord, useMyQuestions } from "@/entities/support-question";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  Breadcrumbs,
  buttonVariants,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  riseStyle,
  surfaceClass,
} from "@/shared/ui";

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
    return <EmptyState title={t("empty")} description={t("emptyHint")} />;
  }
  return (
    <ul className="flex flex-col gap-4">
      {questions.data.map((question, index) => (
        <li key={question.id} style={riseStyle(index)} className={cn(surfaceClass, "rise p-6")}>
          <QuestionRecord record={question} waiting={t("waiting")} />
        </li>
      ))}
    </ul>
  );
}

export function MyQuestionsPage() {
  const t = useTranslations("pages.my-questions");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        breadcrumbs={
          <Breadcrumbs items={[{ label: t("back"), href: "/applicant" }]} current={t("title")} />
        }
        title={t("title")}
        description={t("lead")}
        actions={
          <Link href="/questions" className={buttonVariants({ variant: "outline" })}>
            {t("ask")}
          </Link>
        }
      />
      <Questions />
    </div>
  );
}
