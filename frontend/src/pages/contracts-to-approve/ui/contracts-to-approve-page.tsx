"use client";

import { useLocale, useTranslations } from "next-intl";
import { ApprovalChain, ContractLinks, useContractsToApprove } from "@/entities/contract";
import { DecideButtons } from "@/features/contract-decide";
import { cn, dateTimeFormat, numberFormat } from "@/shared/lib";
import {
  EmptyState,
  PageHeader,
  QueryState,
  riseStyle,
  surfaceClass,
  wellClass,
} from "@/shared/ui";

export function ContractsToApprovePage() {
  const t = useTranslations("pages.contracts-to-approve");
  const tEntity = useTranslations("entities.contract");
  const locale = useLocale();
  const contracts = useContractsToApprove();
  const moment = dateTimeFormat(locale, { dateStyle: "medium" });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });

  const share = numberFormat(locale, { maximumFractionDigits: 2 });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} description={t("lead")} />
      <QueryState query={contracts}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState title={t("empty")} description={t("emptyHint")} illustration={null} />
          ) : (
            <ul className="flex flex-col gap-6">
              {items.map((contract, index) => (
                <li key={contract.id} className="rise" style={riseStyle(index)}>
                  <article className={cn(surfaceClass, "flex flex-col")}>
                    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 rounded-t-[0.8125rem] bg-inverse px-5 py-5 text-fg-on-inverse @min-[48rem]:px-7">
                      <div className="flex min-w-0 flex-col gap-1">
                        <h2 className="font-serif text-2xl leading-8 font-semibold break-words">
                          {contract.project_title}
                        </h2>
                        <p className="text-fg-on-inverse-muted">
                          {tEntity(`kinds.${contract.kind}`)}
                        </p>
                      </div>
                      <p className="pt-1 text-sm text-fg-on-inverse-muted">
                        {t("version", { version: contract.version_no })}
                      </p>
                    </header>
                    <div className="grid @min-[60rem]:grid-cols-[minmax(0,1fr)_26rem]">
                      <div className="flex min-w-0 flex-col gap-5 p-5 @min-[48rem]:p-7">
                        <dl className="grid gap-4 @min-[36rem]:grid-cols-2">
                          {[
                            [tEntity("terms.amount"), money.format(contract.terms.amount)],
                            [
                              tEntity("terms.share_percent"),
                              `${share.format(contract.terms.share_percent)}%`,
                            ],
                          ].map(([label, value]) => (
                            <div key={label} className={cn(wellClass, "flex flex-col gap-1 p-5")}>
                              <dt className="text-sm text-fg-muted">{label}</dt>
                              <dd className="font-serif text-[1.75rem] leading-9 font-semibold text-fg">
                                {value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <dl className="grid gap-x-6 gap-y-4 text-sm @min-[36rem]:grid-cols-2">
                          {contract.terms.company_name ? (
                            <div className="flex flex-col gap-0.5">
                              <dt className="text-fg-muted">{tEntity("terms.company_name")}</dt>
                              <dd className="text-base font-medium break-words text-fg">
                                {contract.terms.company_name}
                              </dd>
                            </div>
                          ) : null}
                          <div className="flex flex-col gap-0.5">
                            <dt className="text-fg-muted">{tEntity("terms.fund_signatory")}</dt>
                            <dd className="text-base font-medium break-words text-fg">
                              {contract.terms.fund_signatory}
                            </dd>
                          </div>
                        </dl>
                        {contract.terms.special_terms ? (
                          <div className="flex flex-col gap-0.5 text-sm">
                            <h3 className="text-fg-muted">{tEntity("terms.special_terms")}</h3>
                            <p className="text-base break-words whitespace-pre-line text-fg">
                              {contract.terms.special_terms}
                            </p>
                          </div>
                        ) : null}
                        <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3">
                          <ContractLinks contract={contract} />
                          <p className="text-sm text-fg-muted">
                            {t("sent", {
                              name: contract.created_by ?? "",
                              date: moment.format(new Date(contract.created_at)),
                            })}
                          </p>
                        </div>
                      </div>
                      <section className="flex flex-col gap-5 border-t border-line p-5 @min-[48rem]:p-7 @min-[60rem]:border-t-0 @min-[60rem]:border-l">
                        <h3 className="font-serif text-xl font-semibold text-fg">
                          {tEntity("approvals.label")}
                        </h3>
                        <ApprovalChain approvals={contract.approvals} />
                      </section>
                    </div>
                    <footer className="rounded-b-xl border-t border-line bg-page px-5 py-4 @min-[48rem]:px-7">
                      <DecideButtons contract={contract} />
                    </footer>
                  </article>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
    </div>
  );
}
