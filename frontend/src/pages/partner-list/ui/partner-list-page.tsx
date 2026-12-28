"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { partnerKinds, usePartners, type PartnerFilters } from "@/entities/partner";
import { localizedName, useRegions } from "@/entities/reference";
import { PartnerApplyForm } from "@/features/partner-apply";
import { cn } from "@/shared/lib";
import { EmptyState, Pager, QueryState, Segmented, SelectField, surfaceClass } from "@/shared/ui";
import { PartnerCard } from "./partner-card";
import { PartnerSteps } from "./partner-steps";

export function PartnerListPage() {
  const t = useTranslations("pages.partner-list");
  const tPartner = useTranslations("entities.partner");
  const locale = useLocale();
  const regions = useRegions();
  const [filters, setFilters] = useState<PartnerFilters>({ kind: null, regionId: null });
  const [page, setPage] = useState(1);
  const [sent, setSent] = useState(false);
  const partners = usePartners(filters, page);
  const filtered = filters.kind !== null || filters.regionId !== null;
  const change = (patch: Partial<PartnerFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  };

  return (
    <main>
      <section className="bg-inverse text-fg-on-inverse">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-14 @min-[40rem]:px-6">
          <h1 className="font-serif text-4xl font-semibold tracking-tight @min-[40rem]:text-5xl">
            {t("title")}
          </h1>
          <p className="max-w-2xl text-lg text-fg-on-inverse-muted">{t("lead")}</p>
          <p className="mt-4 max-w-3xl border-t border-fg-on-inverse/20 pt-4 text-sm leading-relaxed text-fg-on-inverse-muted">
            {t("disclaimer")}
          </p>
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-14 px-4 pt-8 pb-20 @min-[40rem]:px-6">
        <section aria-labelledby="partner-list-title" className="flex flex-col gap-8">
          <h2 id="partner-list-title" className="sr-only">
            {t("list")}
          </h2>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <Segmented
              label={t("kind")}
              value={filters.kind ?? "all"}
              options={[
                { id: "all", label: t("all") },
                ...partnerKinds.map((kind) => ({ id: kind, label: tPartner(`kinds.${kind}`) })),
              ]}
              onChange={(kind) => {
                change({ kind: kind === "all" ? null : kind });
              }}
            />
            <div className="w-full @min-[40rem]:w-64">
              <SelectField
                id="partner-filter-region"
                label={t("region")}
                value={filters.regionId ?? ""}
                placeholder={t("allRegions")}
                options={(regions.data ?? []).map((region) => ({
                  value: region.id,
                  label: localizedName(region, locale),
                }))}
                onValue={(value) => {
                  change({ regionId: value || null });
                }}
              />
            </div>
          </div>
          <QueryState query={partners} rows={3}>
            {({ items, total, page_size: size }) => {
              const pages = Math.max(Math.ceil(total / size), 1);
              return total === 0 ? (
                <EmptyState
                  title={t(filtered ? "nothingFound" : "empty")}
                  description={t(filtered ? "nothingFoundHint" : "emptyHint")}
                />
              ) : (
                <div className="flex flex-col gap-5">
                  <p role="status" className="text-sm text-fg-muted">
                    {t("found", { count: total })}
                  </p>
                  <ul
                    key={`${filters.kind ?? ""}-${filters.regionId ?? ""}-${String(page)}`}
                    className="grid gap-5 @min-[44rem]:grid-cols-2 @min-[72rem]:grid-cols-3"
                  >
                    {items.map((partner, index) => (
                      <PartnerCard
                        key={partner.id}
                        partner={partner}
                        index={index}
                        region={regions.data?.find((item) => item.id === partner.region_id)}
                      />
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
            }}
          </QueryState>
        </section>
        <section
          aria-labelledby="partner-apply-title"
          className={cn(
            surfaceClass,
            "grid overflow-hidden @min-[60rem]:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]",
          )}
        >
          <div className="flex flex-col gap-4 bg-inverse p-6 text-fg-on-inverse @min-[40rem]:p-10">
            <h2
              id="partner-apply-title"
              className="font-serif text-3xl font-semibold tracking-tight"
            >
              {t("applyTitle")}
            </h2>
            <p className="text-fg-on-inverse-muted">{t("applyLead")}</p>
            <PartnerSteps sent={sent} />
          </div>
          <div className="p-6 @min-[40rem]:p-10">
            <PartnerApplyForm
              onSent={() => {
                setSent(true);
              }}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
