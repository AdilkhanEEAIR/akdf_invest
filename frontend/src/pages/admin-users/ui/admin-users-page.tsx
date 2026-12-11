import { useTranslations } from "next-intl";
import { EmptyState } from "@/shared/ui";

export function AdminUsersPage() {
  const t = useTranslations("pages.admin-users");

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />
    </section>
  );
}
