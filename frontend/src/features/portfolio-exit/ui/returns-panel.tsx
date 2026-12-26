"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { portfolioKeys, type ProjectDetail } from "@/entities/portfolio-project";
import { deleteCashflow, useProjectReturns, type Cashflow } from "@/entities/project-return";
import { dayFormat, numberFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  FactTable,
  FormError,
  Mark,
  QueryState,
  Sheet,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import { CashflowForm } from "./cashflow-form";
import { ExitPlanForm } from "./exit-plan-form";

interface ReturnsPanelProps {
  project: ProjectDetail;
  isAnalyst: boolean;
  onExit: () => void;
}

export function ReturnsPanel({ project, isAnalyst, onExit }: ReturnsPanelProps) {
  const t = useTranslations("features.portfolio-exit");
  const locale = useLocale();
  const day = dayFormat(locale);
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const returns = useProjectReturns(project.id);
  const [form, setForm] = useState<"flow" | "plan" | null>(null);
  const [asked, setAsked] = useState<Cashflow | null>(null);
  const active = project.status === "active";
  const canPlan = isAnalyst && active;
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const ratio = numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const percent = numberFormat(locale, { maximumFractionDigits: 2 });
  const remove = useMutation({
    mutationFn: deleteCashflow,
    onSuccess: () => {
      setAsked(null);
      toast.show({ title: t("removed"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
    },
  });

  return (
    <QueryState query={returns} rows={5}>
      {(data) => {
        const figures = [
          ["invested", money.format(data.invested)],
          ["received", money.format(data.received)],
          ["moic", data.moic === null ? "—" : ratio.format(data.moic)],
          ["irr", data.irr_percent === null ? "—" : `${percent.format(data.irr_percent)}%`],
        ] as const;
        return (
          <div className="flex flex-col gap-10">
            <section aria-labelledby="returns-title" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h2 id="returns-title" className="text-lg font-semibold text-fg">
                  {t("title")}
                </h2>
                {data.basis === "estimate" ? <Mark tone="info">{t("estimate")}</Mark> : null}
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @min-[48rem]:flex @min-[48rem]:gap-10">
                {figures.map(([key, value]) => (
                  <div key={key} className="flex min-w-0 flex-col-reverse justify-end">
                    <dt className="text-sm text-fg-muted">{t(`figures.${key}`)}</dt>
                    <dd className="text-xl font-semibold text-fg tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="max-w-[44rem] text-sm text-fg-muted">
                {t(`basis.${data.basis}`, { expected: money.format(data.expected) })}
              </p>
            </section>
            <section aria-labelledby="flows-title" className="flex flex-col gap-3">
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
                <h2 id="flows-title" className="text-lg font-semibold text-fg">
                  {t("flows")}
                </h2>
                {isAnalyst ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setForm("flow");
                    }}
                  >
                    <Plus aria-hidden="true" />
                    {t("addFlow")}
                  </Button>
                ) : null}
              </div>
              {data.cashflows.length === 0 ? (
                <p className="text-fg-muted">{t("noFlows")}</p>
              ) : (
                <FactTable
                  caption={t("flows")}
                  columns={[
                    { title: t("columns.date") },
                    { title: t("columns.kind") },
                    { title: t("columns.note") },
                    { title: t("columns.amount"), number: true },
                  ]}
                  rows={data.cashflows.map((flow, index) => ({
                    key: flow.id ?? `tranche-${String(index)}`,
                    cells: [
                      day(flow.paid_on),
                      t(`kinds.${flow.kind}`),
                      <span key="note" className="min-w-0 break-words">
                        {flow.note ?? "—"}
                      </span>,
                      <span key="amount" className="inline-flex items-center justify-end gap-1">
                        {money.format(flow.kind === "investment" ? -flow.amount : flow.amount)}
                        {isAnalyst && flow.id ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={t("removeNamed", {
                              kind: t(`kinds.${flow.kind}`),
                              date: day(flow.paid_on),
                            })}
                            onClick={() => {
                              remove.reset();
                              setAsked(flow);
                            }}
                          >
                            <X aria-hidden="true" />
                          </Button>
                        ) : null}
                      </span>,
                    ],
                  }))}
                />
              )}
            </section>
            <section aria-labelledby="plan-title" className="flex flex-col gap-3">
              <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
                <h2 id="plan-title" className="text-lg font-semibold text-fg">
                  {t("plan.title")}
                </h2>
                {canPlan ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setForm("plan");
                    }}
                  >
                    <Pencil aria-hidden="true" />
                    {t(data.plan ? "plan.edit" : "plan.create")}
                  </Button>
                ) : null}
              </div>
              {data.plan ? (
                <>
                  <p className="text-fg">
                    {t("plan.lead", {
                      way: t(`ways.${data.plan.way}`),
                      date: day(data.plan.planned_on),
                    })}
                  </p>
                  {data.plan.note ? (
                    <p className="max-w-[44rem] break-words whitespace-pre-line text-fg">
                      {data.plan.note}
                    </p>
                  ) : null}
                  {data.plan.payments.length > 0 ? (
                    <div className="max-w-[30rem]">
                      <FactTable
                        caption={t("plan.payments")}
                        columns={[
                          { title: t("columns.date") },
                          { title: t("columns.amount"), number: true },
                        ]}
                        rows={data.plan.payments.map((payment, index) => ({
                          key: String(index),
                          cells: [day(payment.due_on), money.format(payment.amount)],
                        }))}
                      />
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-fg-muted">{t("plan.empty")}</p>
              )}
            </section>
            {canPlan ? (
              <Button type="button" variant="outline" className="w-fit" onClick={onExit}>
                {t("exitProject")}
              </Button>
            ) : null}
            <Sheet
              open={form !== null}
              onOpenChange={(next) => {
                if (!next) {
                  setForm(null);
                }
              }}
              title={t(form === "plan" ? "plan.title" : "addFlow")}
              closeLabel={t("close")}
            >
              {form === "flow" ? (
                <CashflowForm
                  projectId={project.id}
                  investedAt={project.investment_date}
                  hasTranches={data.has_tranches}
                  onSaved={() => {
                    setForm(null);
                    toast.show({ title: t("flow.saved"), tone: "success" });
                  }}
                />
              ) : null}
              {form === "plan" ? (
                <ExitPlanForm
                  projectId={project.id}
                  investedAt={project.investment_date}
                  plannedExit={project.planned_exit_date}
                  plan={data.plan}
                  onSaved={() => {
                    setForm(null);
                    toast.show({ title: t("plan.saved"), tone: "success" });
                  }}
                />
              ) : null}
            </Sheet>
            <ConfirmDialog
              open={asked !== null}
              onOpenChange={(next) => {
                if (!next) {
                  setAsked(null);
                }
              }}
              tone="danger"
              title={t("removeTitle")}
              description={
                asked
                  ? t("removeText", {
                      kind: t(`kinds.${asked.kind}`),
                      date: day(asked.paid_on),
                      amount: money.format(asked.amount),
                    })
                  : ""
              }
              confirmLabel={t("remove")}
              cancelLabel={t("back")}
              pending={remove.isPending}
              onConfirm={() => {
                if (asked?.id) {
                  remove.mutate(asked.id);
                }
              }}
            >
              <FormError message={remove.error ? errorMessage(remove.error) : undefined} />
            </ConfirmDialog>
          </div>
        );
      }}
    </QueryState>
  );
}
