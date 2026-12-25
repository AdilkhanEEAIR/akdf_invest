"use client";

import { useLocale, useTranslations } from "next-intl";
import { dateTimeFormat } from "@/shared/lib";
import type { AskedQuestion } from "../model/schema";

interface QuestionRecordProps {
  record: AskedQuestion;
  waiting: string;
}

export function QuestionRecord({ record, waiting }: QuestionRecordProps) {
  const t = useTranslations("entities.support-question");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" });

  return (
    <article className="flex flex-col gap-4" data-status={record.status}>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm text-fg-muted">{time.format(new Date(record.created_at))}</p>
        <p className="font-semibold break-words whitespace-pre-line text-fg">{record.question}</p>
      </div>
      <div className="flex flex-col gap-1.5 border-t border-line pt-4">
        {record.status === "answered" && record.handled_at ? (
          <>
            <p className="text-sm text-fg-muted">
              {t("staff", { date: time.format(new Date(record.handled_at)) })}
            </p>
            <p className="break-words whitespace-pre-line text-fg">{record.answer}</p>
          </>
        ) : (
          <p className="text-fg-muted">{record.status === "closed" ? t("closed") : waiting}</p>
        )}
      </div>
    </article>
  );
}
