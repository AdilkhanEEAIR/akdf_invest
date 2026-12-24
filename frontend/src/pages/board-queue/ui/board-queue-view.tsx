"use client";

import { useLocale, useTranslations } from "next-intl";
import { useBoardQueue } from "@/entities/application";
import { dateTimeFormat } from "@/shared/lib";
import { PageHeader } from "@/shared/ui";
import { DecisionQueue } from "@/widgets/decision-queue";

export function BoardQueueView() {
  const t = useTranslations("pages.board-queue");
  const locale = useLocale();
  const queue = useBoardQueue();
  const date = dateTimeFormat(locale, { day: "numeric", month: "long" });
  const waiting = queue.data?.waiting ?? [];
  const nearest = waiting
    .map((item) => item.current_stage?.due_at ?? item.decision_due_at)
    .filter((value) => value !== null)
    .sort()[0];
  const voting = waiting.some((item) => item.voting);
  let lead: string | undefined;
  if (queue.data) {
    lead =
      waiting.length === 0
        ? t("leadCalm")
        : t(voting ? "leadVotes" : "leadDecisions", { count: waiting.length });
    if (nearest) {
      lead = `${lead}, ${t("nearest", { date: date.format(new Date(nearest)) })}`;
    }
  }

  return (
    <>
      <PageHeader title={t("title")} description={lead} />
      <DecisionQueue />
    </>
  );
}
