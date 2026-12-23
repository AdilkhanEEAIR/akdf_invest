"use client";

import { useTranslations } from "next-intl";
import { useRequirements } from "@/entities/document";
import { useRegions, useSectors, type ReferenceKind } from "@/entities/reference";
import { CreateReferenceForm, ReferenceRow, RequirementManager } from "@/features/reference-manage";
import { ErrorState, LoadingState, PageHeader } from "@/shared/ui";

function ReferenceSection({ kind }: { kind: ReferenceKind }) {
  const t = useTranslations("pages.admin-references");
  const sectors = useSectors();
  const regions = useRegions();
  const query = kind === "sectors" ? sectors : regions;

  return (
    <section aria-labelledby={`${kind}-title`} className="flex flex-col gap-4">
      <h2 id={`${kind}-title`} className="text-2xl font-semibold tracking-tight text-fg">
        {t(`sections.${kind}`)}
      </h2>
      {query.isPending ? <LoadingState rows={4} /> : null}
      {query.isError ? (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : null}
      {query.data ? (
        <div className="relative overflow-x-auto rounded-xl border-2 border-line-card bg-surface shadow-xs">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <caption className="sr-only">{t(`sections.${kind}`)}</caption>
            <thead className="bg-sunken text-xs tracking-wide text-fg-muted uppercase">
              <tr>
                <th scope="col" className="p-3 font-semibold">
                  {t("columns.code")}
                </th>
                <th scope="col" className="p-3 font-semibold">
                  RU
                </th>
                <th scope="col" className="p-3 font-semibold">
                  KY
                </th>
                <th scope="col" className="p-3 font-semibold">
                  EN
                </th>
                <th scope="col" className="p-3 font-semibold">
                  {t("columns.active")}
                </th>
                <th scope="col" className="p-3 font-semibold">
                  <span className="sr-only">{t("columns.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((item) => (
                <ReferenceRow
                  key={`${item.id}-${item.name_ru}-${item.name_ky}-${item.name_en}`}
                  kind={kind}
                  item={item}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <CreateReferenceForm kind={kind} />
    </section>
  );
}

function RequirementSection() {
  const t = useTranslations("pages.admin-references");
  const requirements = useRequirements();

  return (
    <section aria-labelledby="requirements-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="requirements-title" className="text-2xl font-semibold tracking-tight text-fg">
          {t("sections.requirements")}
        </h2>
        <p className="text-sm text-fg-muted">{t("requirementsLead")}</p>
      </div>
      {requirements.isPending ? <LoadingState rows={4} /> : null}
      {requirements.isError ? (
        <ErrorState
          error={requirements.error}
          onRetry={() => {
            void requirements.refetch();
          }}
        />
      ) : null}
      {requirements.data ? <RequirementManager requirements={requirements.data} /> : null}
    </section>
  );
}

export function AdminReferencesView() {
  const t = useTranslations("pages.admin-references");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t("title")} description={t("hint")} />
      <ReferenceSection kind="sectors" />
      <ReferenceSection kind="regions" />
      <RequirementSection />
    </div>
  );
}
