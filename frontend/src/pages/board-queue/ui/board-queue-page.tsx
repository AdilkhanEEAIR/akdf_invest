import { useTranslations } from "next-intl";
import { PageHeader } from "@/shared/ui";
import { DecisionQueue } from "@/widgets/decision-queue";

export function BoardQueuePage() {
  const t = useTranslations("pages.board-queue");

  return (
    <section className="flex max-w-[70rem] flex-col gap-6">
      <PageHeader title={t("title")} />
      <DecisionQueue />
    </section>
  );
}
