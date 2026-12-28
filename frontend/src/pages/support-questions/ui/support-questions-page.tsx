"use client";

import { UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useStaffQuestions, type StaffQuestion } from "@/entities/support-question";
import { QuestionReply } from "@/features/question-reply";
import { cn, dateTimeFormat } from "@/shared/lib";
import {
  EmptyState,
  ErrorState,
  initialsOf,
  LoadingState,
  PageHeader,
  Pager,
  riseStyle,
  surfaceClass,
  TabPanel,
  Tabs,
} from "@/shared/ui";

type Tab = "new" | "handled";

function useMoment(): (value: string) => string {
  const t = useTranslations("pages.support-questions");
  const locale = useLocale();
  const [today] = useState(() => new Date().toDateString());
  const time = dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });
  const full = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (value) => {
    const date = new Date(value);
    return date.toDateString() === today
      ? t("today", { time: time.format(date) })
      : full.format(date);
  };
}

function QuestionRow({
  question,
  primary,
  index,
}: {
  question: StaffQuestion;
  primary: boolean;
  index: number;
}) {
  const t = useTranslations("pages.support-questions");
  const moment = useMoment();
  const who = [question.asked_by ?? t("guest"), question.organization].filter(Boolean).join(", ");
  const handled = question.handled_at
    ? { name: question.handled_by ?? "", date: moment(question.handled_at) }
    : null;

  return (
    <li
      className={cn(surfaceClass, "rise flex flex-col gap-5 p-5 @min-[40rem]:p-6")}
      style={riseStyle(index)}
    >
      <div className="flex items-start gap-3.5">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-fg-brand"
        >
          {question.asked_by ? initialsOf(question.asked_by) : <UserRound className="size-5" />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-fg-muted">
            <p className="min-w-0 break-words">
              {who} · {t(`languages.${question.locale}`)}
            </p>
            <time dateTime={question.created_at}>{moment(question.created_at)}</time>
          </div>
          <p className="w-fit max-w-full rounded-2xl rounded-tl-sm bg-page px-4 py-3 text-lg leading-7 font-semibold break-words whitespace-pre-line text-fg">
            {question.question}
          </p>
        </div>
      </div>
      <div className="@min-[40rem]:pl-13.5">
        {handled ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-fg-muted">
              {t(question.status === "answered" ? "answeredBy" : "closedBy", handled)}
            </p>
            {question.answer ? (
              <p className="w-fit max-w-full rounded-2xl rounded-tr-sm bg-brand-soft px-4 py-3 break-words whitespace-pre-line text-fg">
                {question.answer}
              </p>
            ) : null}
          </div>
        ) : (
          <QuestionReply questionId={question.id} primary={primary} />
        )}
      </div>
    </li>
  );
}

function Questions({ tab }: { tab: Tab }) {
  const t = useTranslations("pages.support-questions");
  const [page, setPage] = useState(1);
  const questions = useStaffQuestions(tab === "handled", page);

  if (questions.isPending) {
    return <LoadingState rows={3} label={t("loading")} />;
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
  const { items, total, page_size: size } = questions.data;
  const pages = Math.max(Math.ceil(total / size), 1);
  if (total === 0) {
    return tab === "new" ? (
      <EmptyState title={t("emptyNew")} description={t("emptyNewHint")} />
    ) : (
      <EmptyState title={t("emptyHandled")} description={t("emptyHandledHint")} />
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col gap-4">
        {items.map((question, index) => (
          <QuestionRow key={question.id} question={question} primary={index === 0} index={index} />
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
}

export function SupportQuestionsPage() {
  const t = useTranslations("pages.support-questions");
  const [tab, setTab] = useState<Tab>("new");
  const fresh = useStaffQuestions(false, 1);
  const count = fresh.data?.new_total;
  const lead = count === 0 ? t("leadCalm") : t("lead", { count: count ?? 0 });

  return (
    <div className="flex max-w-[60rem] flex-col gap-6">
      <PageHeader title={t("title")} description={count === undefined ? undefined : lead} />
      <div className="flex flex-col gap-5">
        <Tabs
          label={t("tabs.label")}
          tabs={[
            { id: "new", label: count ? `${t("tabs.new")} ${String(count)}` : t("tabs.new") },
            { id: "handled", label: t("tabs.handled") },
          ]}
          value={tab}
          onChange={setTab}
        />
        <TabPanel id={tab}>
          <Questions key={tab} tab={tab} />
        </TabPanel>
      </div>
    </div>
  );
}
