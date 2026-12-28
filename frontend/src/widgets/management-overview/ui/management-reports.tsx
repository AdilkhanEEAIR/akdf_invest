"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  useManagementReports,
  type ManagementReports as Reports,
  type OverviewPeriod,
} from "@/entities/overview";
import { Link } from "@/shared/i18n";
import { cn, numberFormat } from "@/shared/lib";
import { FactTable, Mark, Meter, Panel, QueryState, surfaceClass, tileClass } from "@/shared/ui";
import { MonthlyPacks } from "./monthly-packs";

const FEW_STAGES = 5;

interface ContentProps {
  data: Reports;
  applicationHref: (id: string) => string;
}

function Content({ data, applicationHref }: ContentProps) {
  const t = useTranslations("widgets.management-overview.reports");
  const locale = useLocale();
  const money = numberFormat(locale, { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const share = (row: { finished: number; on_time: number }) =>
    percent.format(row.finished === 0 ? 0 : row.on_time / row.finished);
  const finished = data.stages.reduce((sum, row) => sum + row.finished, 0);
  const onTime = data.stages.reduce((sum, row) => sum + row.on_time, 0);
  const none = <p className="text-sm text-fg-muted">{t("empty")}</p>;

  return (
    <div className="flex flex-col gap-6">
      <div className={cn(surfaceClass, "flex flex-col gap-4 p-5 @min-[40rem]:p-6")}>
        <p className="font-serif text-2xl leading-8 font-semibold text-fg">
          {finished === 0 ? t("leadNone") : t("lead", { onTime, finished })}
        </p>
        {finished === 0 ? null : <Meter value={onTime / finished} tone="good" />}
      </div>
      <Panel id="reports-regions" title={t("regions.title")}>
        {data.regions.length === 0 ? (
          none
        ) : (
          <FactTable
            caption={t("regions.title")}
            columns={[
              { title: t("regions.region") },
              { title: t("regions.submitted"), number: true },
              { title: t("regions.requested"), number: true },
              { title: t("regions.approved"), number: true },
              { title: t("regions.approvedAmount"), number: true },
              { title: t("regions.jobs"), number: true },
            ]}
            rows={data.regions.map((row) => ({
              key: row.id ?? "unknown",
              cells: [
                row.title ?? t("unknown"),
                row.submitted,
                money.format(row.requested_amount),
                row.approved,
                money.format(row.approved_amount),
                row.jobs,
              ],
            }))}
          />
        )}
      </Panel>
      <Panel id="reports-stages" title={t("stages.title")} description={t("stages.hint")}>
        {data.stages.length === 0 ? (
          none
        ) : (
          <FactTable
            caption={t("stages.title")}
            columns={[
              { title: t("stages.stage") },
              { title: t("finished"), number: true },
              { title: t("onTime"), number: true },
              { title: t("share"), number: true },
            ]}
            rows={data.stages.map((row) => ({
              key: row.code,
              cells: [row.title, row.finished, row.on_time, share(row)],
            }))}
          />
        )}
      </Panel>
      <Panel id="reports-analysts" title={t("analysts.title")} description={t("analysts.hint")}>
        {data.analysts.length === 0 ? (
          none
        ) : (
          <FactTable
            caption={t("analysts.title")}
            columns={[
              { title: t("analysts.analyst") },
              { title: t("analysts.applications"), number: true },
              { title: t("finished"), number: true },
              { title: t("onTime"), number: true },
              { title: t("share"), number: true },
            ]}
            rows={data.analysts.map((row) => ({
              key: row.analyst_id ?? "unassigned",
              cells: [
                <span key="name" className="flex flex-wrap items-center gap-2">
                  {row.name ?? t("unassigned")}
                  {row.finished < FEW_STAGES ? <Mark>{t("few")}</Mark> : null}
                </span>,
                row.applications,
                row.finished,
                row.on_time,
                share(row),
              ],
            }))}
          />
        )}
      </Panel>
      <Panel id="reports-pauses" title={t("pauses.title")} description={t("pauses.hint")}>
        {data.pauses.length === 0 ? (
          <p className="text-sm text-fg-muted">{t("pauses.empty")}</p>
        ) : (
          <ul data-row="2" className="card-grid grid gap-3">
            {data.pauses.map((pause) => (
              <li
                key={pause.application_id}
                className={cn(
                  tileClass,
                  "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1",
                )}
              >
                <Link
                  href={applicationHref(pause.application_id)}
                  className="font-medium text-fg-brand underline-offset-4 hover:underline"
                >
                  {[pause.number, pause.title].filter(Boolean).join(" · ")}
                </Link>
                <span className="font-serif text-lg font-semibold text-fg">
                  {t("pauses.days", { count: pause.days })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

interface ManagementReportsProps {
  period: OverviewPeriod;
  applicationHref: (id: string) => string;
}

export function ManagementReports({ period, applicationHref }: ManagementReportsProps) {
  const t = useTranslations("widgets.management-overview.packs");
  const reports = useManagementReports(period);

  return (
    <div className="flex flex-col gap-6">
      <QueryState query={reports} rows={8}>
        {(data) => <Content data={data} applicationHref={applicationHref} />}
      </QueryState>
      <Panel id="reports-packs" title={t("heading")} description={t("hint")}>
        <MonthlyPacks />
      </Panel>
    </div>
  );
}
