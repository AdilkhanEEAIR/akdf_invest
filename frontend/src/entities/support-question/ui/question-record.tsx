"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
import { StateGlyph, tileClass, wellClass } from "@/shared/ui";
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
    <article className="flex flex-col gap-5" data-status={record.status}>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-fg-muted">
          {t("asked", { date: time.format(new Date(record.created_at)) })}
        </p>
        <p className="font-serif text-xl leading-8 font-semibold break-words whitespace-pre-line text-fg">
          {record.question}
        </p>
      </div>
      {record.status === "answered" && record.handled_at ? (
        <div className={cn(tileClass, "flex flex-col gap-3 p-5")}>
          <p className="flex items-center gap-2.5 text-sm text-fg-muted">
            <StateGlyph tone="good" state="done" className="size-6" />
            {t("staff", { date: time.format(new Date(record.handled_at)) })}
          </p>
          <p className="leading-relaxed break-words whitespace-pre-line text-fg">{record.answer}</p>
        </div>
      ) : (
        <p className={cn(wellClass, "p-5 text-fg")}>
          {record.status === "closed" ? t("closed") : waiting}
        </p>
      )}
    </article>
  );
}
