"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  PartnerState,
  useStaffPartners,
  type PartnerGroup,
  type StaffPartner,
} from "@/entities/partner";
import { localizedName, useRegions } from "@/entities/reference";
import { PartnerSheet } from "@/features/partner-manage";
import { cn, dateTimeFormat, dayFormat } from "@/shared/lib";
import {
  buttonVariants,
  coverLinkClass,
  EmptyState,
  liftClass,
  PageHeader,
  Pager,
  QueryState,
  riseStyle,
  surfaceClass,
  TabPanel,
  Tabs,
  wellClass,
} from "@/shared/ui";

function PartnerCard({
  partner,
  index,
  onOpen,
}: {
  partner: StaffPartner;
  index: number;
  onOpen: () => void;
}) {
  const t = useTranslations("pages.admin-partners");
  const tPartner = useTranslations("entities.partner.kinds");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const regions = useRegions();
  const region = regions.data?.find((item) => item.id === partner.region_id);

  return (
    <li className="rise flex" style={riseStyle(index)}>
      <article className={cn(surfaceClass, liftClass, "relative flex w-full flex-col")}>
        <div className="flex flex-1 flex-col gap-4 p-5 @min-[40rem]:p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 flex-col gap-1">
              <h2>
                <button
                  type="button"
                  className={cn(
                    coverLinkClass,
                    "cursor-pointer text-left font-serif text-xl leading-7 font-semibold break-words text-fg",
                  )}
                  onClick={onOpen}
                >
                  {partner.name}
                </button>
              </h2>
              <p className="text-sm text-fg-muted">
                {[tPartner(partner.kind), region ? localizedName(region, locale) : null]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <PartnerState partner={partner} />
          </div>
          <p className="line-clamp-3 break-words text-fg">{partner.about}</p>
          <p className={cn(wellClass, "mt-auto text-sm font-medium break-all text-fg")}>
            {partner.contact}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-line bg-page px-5 py-4 @min-[40rem]:px-6">
          <p className="text-sm font-medium text-fg">
            {partner.accredited_until
              ? t("until", { date: day(partner.accredited_until) })
              : t("received", { date: moment.format(new Date(partner.created_at)) })}
          </p>
          <span
            aria-hidden="true"
            className={buttonVariants({
              variant: partner.status === "applied" ? "default" : "outline",
            })}
          >
            {t(partner.status === "applied" ? "review" : "open")}
          </span>
        </div>
      </article>
    </li>
  );
}

function Partners({
  group,
  onOpen,
}: {
  group: PartnerGroup;
  onOpen: (partner: StaffPartner) => void;
}) {
  const t = useTranslations("pages.admin-partners");
  const [page, setPage] = useState(1);
  const partners = useStaffPartners(group, page);

  return (
    <QueryState query={partners} rows={3}>
      {({ items, total, page_size: size }) => {
        const pages = Math.max(Math.ceil(total / size), 1);
        return total === 0 ? (
          <EmptyState title={t(`empty.${group}.title`)} description={t(`empty.${group}.text`)} />
        ) : (
          <div className="flex flex-col gap-5">
            <ul data-row="2" className="card-grid grid gap-5">
              {items.map((partner, index) => (
                <PartnerCard
                  key={partner.id}
                  partner={partner}
                  index={index}
                  onOpen={() => {
                    onOpen(partner);
                  }}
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
  );
}

export function AdminPartnersPage() {
  const t = useTranslations("pages.admin-partners");
  const [group, setGroup] = useState<PartnerGroup>("applied");
  const [opened, setOpened] = useState<StaffPartner | null>(null);
  const waiting = useStaffPartners("applied", 1).data?.applied_total;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={waiting === undefined ? undefined : t("lead", { count: waiting })}
      />
      <div className="flex flex-col gap-5">
        <Tabs
          label={t("title")}
          tabs={[
            {
              id: "applied",
              label: waiting ? `${t("tabs.applied")} ${String(waiting)}` : t("tabs.applied"),
            },
            { id: "active", label: t("tabs.active") },
            { id: "hidden", label: t("tabs.hidden") },
          ]}
          value={group}
          onChange={setGroup}
        />
        <TabPanel id={group}>
          <Partners key={group} group={group} onOpen={setOpened} />
        </TabPanel>
      </div>
      <PartnerSheet
        partner={opened}
        onClose={() => {
          setOpened(null);
        }}
      />
    </div>
  );
}
