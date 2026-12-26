"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  partnerKinds,
  usePartners,
  type PartnerFilters,
  type PublicPartner,
} from "@/entities/partner";
import { localizedName, useRegions, type Region } from "@/entities/reference";
import { PartnerApplyForm } from "@/features/partner-apply";
import { dayFormat } from "@/shared/lib";
import { EmptyState, Pager, QueryState, SelectField, ToggleChip } from "@/shared/ui";

function PartnerRow({ partner, region }: { partner: PublicPartner; region: Region | undefined }) {
  const t = useTranslations("pages.partner-list");
  const tPartner = useTranslations("entities.partner");
  const locale = useLocale();
  const place = region ? localizedName(region, locale) : null;

  return (
    <li className="grid gap-x-10 gap-y-3 border-t border-line py-6 first:border-t-0 first:pt-0 @min-[52rem]:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h3 className="text-lg font-semibold break-words text-fg">{partner.name}</h3>
        <p className="text-sm text-fg-muted">
          {[tPartner(`kinds.${partner.kind}`), place].filter(Boolean).join(", ")}
        </p>
        <p className="max-w-2xl break-words whitespace-pre-line text-fg">{partner.about}</p>
      </div>
      <dl className="flex flex-col gap-2 text-sm">
        <div>
          <dt className="text-fg-muted">{t("contact")}</dt>
          <dd className="font-medium break-words text-fg">{partner.contact}</dd>
        </div>
        <div>
          <dt className="text-fg-muted">{t("languages")}</dt>
          <dd className="text-fg">
            {partner.languages.map((language) => tPartner(`languages.${language}`)).join(", ")}
          </dd>
        </div>
        {partner.accredited_until ? (
          <div>
            <dt className="text-fg-muted">{t("until")}</dt>
            <dd className="text-fg">
              {dayFormat(locale, { dateStyle: "long" })(partner.accredited_until)}
            </dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}

export function PartnerListPage() {
  const t = useTranslations("pages.partner-list");
  const tPartner = useTranslations("entities.partner");
  const locale = useLocale();
  const regions = useRegions();
  const [filters, setFilters] = useState<PartnerFilters>({ kind: null, regionId: null });
  const [page, setPage] = useState(1);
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
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-14 px-4 pt-8 pb-20 @min-[40rem]:px-6">
        <section aria-labelledby="partner-list-title" className="flex flex-col gap-8">
          <h2 id="partner-list-title" className="sr-only">
            {t("list")}
          </h2>
          <p className="max-w-3xl text-fg">{t("disclaimer")}</p>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <div role="group" aria-label={t("kind")} className="flex flex-wrap gap-2">
              {partnerKinds.map((kind) => (
                <ToggleChip
                  key={kind}
                  pressed={filters.kind === kind}
                  onPressedChange={(pressed) => {
                    change({ kind: pressed ? kind : null });
                  }}
                >
                  {tPartner(`kinds.${kind}`)}
                </ToggleChip>
              ))}
            </div>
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
                  <ul className="flex flex-col">
                    {items.map((partner) => (
                      <PartnerRow
                        key={partner.id}
                        partner={partner}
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
          className="grid gap-x-16 gap-y-6 border-t border-line pt-12 @min-[60rem]:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
        >
          <div className="flex flex-col gap-3">
            <h2
              id="partner-apply-title"
              className="font-serif text-3xl font-semibold tracking-tight text-fg"
            >
              {t("applyTitle")}
            </h2>
            <p className="text-fg-muted">{t("applyLead")}</p>
          </div>
          <PartnerApplyForm />
        </section>
      </div>
    </main>
  );
}
