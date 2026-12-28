"use client";

import { useTranslations } from "next-intl";
import {
  QuestionRecord,
  useQuestionLink,
  type useQuestionByCode,
} from "@/entities/support-question";
import { isApiError } from "@/shared/api";
import { Button, CopyField, ErrorState, LoadingState, Outcome } from "@/shared/ui";

interface AskedQuestionViewProps {
  code: string;
  question: ReturnType<typeof useQuestionByCode>;
  onNew: () => void;
}

export function AskedQuestionView({ code, question, onNew }: AskedQuestionViewProps) {
  const t = useTranslations("pages.question-answer");
  const linkTo = useQuestionLink();

  if (question.isPending) {
    return <LoadingState rows={3} />;
  }
  if (question.isError) {
    return isApiError(question.error) && question.error.status === 404 ? (
      <Outcome
        level={2}
        title={t("missing")}
        text={t("missingHint")}
        reasonsTitle={t("reasonsTitle")}
        reasons={[t("reasons.cut"), t("reasons.old")]}
      >
        <Button type="button" size="lg" onClick={onNew}>
          {t("askNew")}
        </Button>
      </Outcome>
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
    <div className="flex flex-col gap-8">
      <QuestionRecord record={question.data} waiting={t("waiting")} />
      {question.data.status === "new" ? (
        <div className="flex flex-col gap-2.5">
          <CopyField
            id="question-link"
            label={t("link.label")}
            value={linkTo(code)}
            copyLabel={t("link.copy")}
            copiedLabel={t("link.copied")}
          />
          <p className="text-sm text-fg-muted">{t("link.keep")}</p>
        </div>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="h-auto min-h-11 max-w-full self-start whitespace-normal"
        onClick={onNew}
      >
        {t("askMore")}
      </Button>
    </div>
  );
}
