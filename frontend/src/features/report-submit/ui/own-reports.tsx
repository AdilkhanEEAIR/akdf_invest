"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useQuarterName } from "@/entities/portfolio-project";
import { ReportRow, useProjectReports, type ProjectReport } from "@/entities/project-report";
import { Button, QueryState, Sheet, useToast } from "@/shared/ui";
import { ReportForm } from "./report-form";

function isWaiting(item: ProjectReport): boolean {
  return item.status === "due" || item.status === "returned";
}

export function OwnReports({ projectId, active }: { projectId: string; active: boolean }) {
  const t = useTranslations("features.report-submit");
  const quarter = useQuarterName();
  const toast = useToast();
  const reports = useProjectReports(projectId);
  const [opened, setOpened] = useState<ProjectReport | null>(null);

  return (
    <section aria-labelledby="own-reports" className="flex flex-col gap-3">
      <h2 id="own-reports" className="text-lg font-semibold text-fg">
        {t("heading")}
      </h2>
      <QueryState query={reports}>
        {({ items }) => {
          const waiting = items
            .filter(isWaiting)
            .sort((one, other) => one.period.localeCompare(other.period));
          const sent = items.filter((item) => !isWaiting(item));
          return items.length === 0 ? (
            <p className="text-fg-muted">{t("empty")}</p>
          ) : (
            <ul className="flex flex-col border-t border-line">
              {[...waiting, ...sent].map((item) => (
                <ReportRow
                  key={item.id}
                  item={item}
                  title={quarter(item.period)}
                  actions={
                    active && isWaiting(item) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={item === waiting[0] ? "default" : "outline"}
                        aria-label={t(item.status === "returned" ? "fixNamed" : "fillNamed", {
                          period: quarter(item.period),
                        })}
                        onClick={() => {
                          setOpened(item);
                        }}
                      >
                        {t(item.status === "returned" ? "fix" : "fill")}
                      </Button>
                    ) : null
                  }
                />
              ))}
            </ul>
          );
        }}
      </QueryState>
      <Sheet
        open={opened !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOpened(null);
          }
        }}
        title={opened ? t("formTitle", { period: quarter(opened.period) }) : ""}
        closeLabel={t("close")}
      >
        {opened ? (
          <ReportForm
            item={opened}
            onSaved={() => {
              setOpened(null);
              toast.show({ title: t("sent"), tone: "success" });
            }}
          />
        ) : null}
      </Sheet>
    </section>
  );
}
