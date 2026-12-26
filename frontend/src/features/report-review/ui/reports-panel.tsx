"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  metricKinds,
  portfolioKeys,
  useQuarterName,
  type MetricKind,
  type ProjectDetail,
} from "@/entities/portfolio-project";
import {
  ReportRow,
  reviewReport,
  useProjectReports,
  type ProjectReport,
} from "@/entities/project-report";
import { numberFormat } from "@/shared/lib";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FactTable,
  FormError,
  QueryState,
  TextareaField,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

interface ReportsPanelProps {
  project: ProjectDetail;
  canManage: boolean;
}

export function ReportsPanel({ project, canManage }: ReportsPanelProps) {
  const t = useTranslations("features.report-review");
  const tProject = useTranslations("entities.portfolio-project");
  const locale = useLocale();
  const quarter = useQuarterName();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const reports = useProjectReports(project.id);
  const [asked, setAsked] = useState<{ item: ProjectReport; accept: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const count = numberFormat(locale, { maximumFractionDigits: 0 });
  const money = numberFormat(locale, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
  const review = useMutation({
    mutationFn: ({ item, accept }: { item: ProjectReport; accept: boolean }) =>
      reviewReport(item.id, { accept, note: accept ? null : note.trim() }),
    onSuccess: (_, { accept }) => {
      setOpen(false);
      toast.show({ title: t(accept ? "accepted" : "returned"), tone: "success" });
      void queryClient.invalidateQueries({ queryKey: portfolioKeys.all });
    },
  });
  const ask = (item: ProjectReport, accept: boolean) => {
    review.reset();
    setNote("");
    setAsked({ item, accept });
    setOpen(true);
  };
  const shown = (metric: MetricKind, value: number | null | undefined) => {
    if (value === null || value === undefined) {
      return "—";
    }
    return metric === "jobs" ? count.format(value) : money.format(value);
  };
  const compared = (item: ProjectReport, items: ProjectReport[]) => {
    const previous = items.find((row) => row.period < item.period && row.status === "accepted");
    return (
      <FactTable
        caption={t("compare", { period: quarter(item.period) })}
        columns={[
          { title: t("columns.metric") },
          { title: t("columns.reported"), number: true },
          { title: t("columns.plan"), number: true },
          {
            title: previous ? quarter(previous.period) : t("columns.previous"),
            number: true,
          },
        ]}
        rows={metricKinds.map((metric) => ({
          key: metric,
          cells: [
            tProject(`metrics.${metric}`),
            shown(metric, item[metric]),
            shown(
              metric,
              project.metrics.find((row) => row.period === item.period && row.metric === metric)
                ?.plan_value,
            ),
            shown(metric, previous?.[metric]),
          ],
        }))}
      />
    );
  };

  return (
    <section aria-labelledby="reports-title" className="flex flex-col gap-3">
      <h2 id="reports-title" className="text-lg font-semibold text-fg">
        {t("heading")}
      </h2>
      <QueryState query={reports}>
        {({ items }) => {
          const submitted = items.filter((item) => item.status === "submitted");
          const others = items.filter((item) => item.status !== "submitted");
          return items.length === 0 ? (
            <EmptyState illustration={null} title={t("empty")} />
          ) : (
            <ul className="flex flex-col border-t border-line">
              {[...submitted, ...others].map((item) => (
                <ReportRow
                  key={item.id}
                  item={item}
                  title={quarter(item.period)}
                  hideFigures={item.status === "submitted"}
                  actions={
                    canManage && item.status === "submitted" ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            ask(item, true);
                          }}
                        >
                          {t("accept")}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            ask(item, false);
                          }}
                        >
                          {t("return")}
                        </Button>
                      </>
                    ) : null
                  }
                >
                  {item.status === "submitted" ? (
                    <div className="max-w-[44rem]">{compared(item, items)}</div>
                  ) : null}
                </ReportRow>
              ))}
            </ul>
          );
        }}
      </QueryState>
      {asked ? (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title={t(asked.accept ? "acceptTitle" : "returnTitle", {
            period: quarter(asked.item.period),
          })}
          description={t(asked.accept ? "acceptText" : "returnText")}
          confirmLabel={t(asked.accept ? "accept" : "return")}
          cancelLabel={t("back")}
          tone={asked.accept ? "default" : "danger"}
          pending={review.isPending}
          confirmDisabled={!asked.accept && !note.trim()}
          onConfirm={() => {
            review.mutate(asked);
          }}
        >
          {asked.accept ? null : (
            <TextareaField
              id="report-note"
              label={t("note")}
              value={note}
              onValue={setNote}
              maxLength={2000}
            />
          )}
          <FormError message={review.error ? errorMessage(review.error) : undefined} />
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
