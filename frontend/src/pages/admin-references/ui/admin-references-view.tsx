"use client";

import { useTranslations } from "next-intl";
import { useRegions, useSectors, type ReferenceKind } from "@/entities/reference";
import { CreateReferenceForm, ReferenceRow } from "@/features/reference-manage";
import { ErrorState, LoadingState } from "@/shared/ui";

function ReferenceSection({ kind }: { kind: ReferenceKind }) {
  const t = useTranslations("pages.admin-references");
  const sectors = useSectors();
  const regions = useRegions();
  const query = kind === "sectors" ? sectors : regions;

  return (
    <section aria-labelledby={`${kind}-title`} className="flex flex-col gap-3">
      <h2 id={`${kind}-title`} className="text-xl font-semibold tracking-tight">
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
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <caption className="sr-only">{t(`sections.${kind}`)}</caption>
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.code")}
                </th>
                <th scope="col" className="p-2 font-medium">
                  RU
                </th>
                <th scope="col" className="p-2 font-medium">
                  KY
                </th>
                <th scope="col" className="p-2 font-medium">
                  EN
                </th>
                <th scope="col" className="p-2 font-medium">
                  {t("columns.actions")}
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

export function AdminReferencesView() {
  const t = useTranslations("pages.admin-references");
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("hint")}</p>
      </div>
      <ReferenceSection kind="sectors" />
      <ReferenceSection kind="regions" />
    </div>
  );
}
