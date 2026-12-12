import { useTranslations } from "next-intl";
import { DecisionQueue } from "@/widgets/decision-queue";

export function BoardQueuePage() {
  const t = useTranslations("pages.board-queue");

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <DecisionQueue />
    </section>
  );
}
