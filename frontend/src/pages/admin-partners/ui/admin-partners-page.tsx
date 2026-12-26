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
import { dateTimeFormat, dayFormat } from "@/shared/lib";
import { EmptyState, PageHeader, Pager, QueryState, TabPanel, Tabs } from "@/shared/ui";

function Partners({
  group,
  onOpen,
}: {
  group: PartnerGroup;
  onOpen: (partner: StaffPartner) => void;
}) {
  const t = useTranslations("pages.admin-partners");
  const tPartner = useTranslations("entities.partner.kinds");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const regions = useRegions();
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
            <ul className="flex flex-col border-b border-line">
              {items.map((partner) => {
                const region = regions.data?.find((item) => item.id === partner.region_id);
                return (
                  <li
                    key={partner.id}
                    className="grid gap-x-6 gap-y-2 border-t border-line py-4 first:border-t-0 @min-[44rem]:grid-cols-[minmax(0,1fr)_auto] @min-[44rem]:items-center"
                  >
                    <div className="flex min-w-0 flex-col gap-1">
                      <button
                        type="button"
                        className="w-fit max-w-full rounded text-left font-semibold break-words text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
                        onClick={() => {
                          onOpen(partner);
                        }}
                      >
                        {partner.name}
                      </button>
                      <p className="text-sm text-fg-muted">
                        {[
                          tPartner(partner.kind),
                          region ? localizedName(region, locale) : null,
                          partner.accredited_until
                            ? t("until", { date: day(partner.accredited_until) })
                            : t("received", { date: moment.format(new Date(partner.created_at)) }),
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </div>
                    <div className="justify-self-start">
                      <PartnerState partner={partner} />
                    </div>
                  </li>
                );
              })}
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
    <div className="flex max-w-[60rem] flex-col gap-6">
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
