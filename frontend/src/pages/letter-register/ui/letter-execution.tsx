"use client";

import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useLetterExecution } from "@/entities/letter";
import { cn, isoDay } from "@/shared/lib";
import { Button, FactTable, FigureTiles, InputField, Panel, QueryState } from "@/shared/ui";

const figures = [
  "received",
  "unresolved",
  "in_work",
  "done_on_time",
  "done_late",
  "filed",
  "sent",
] as const;

export function LetterExecutionReport({ onShowOverdue }: { onShowOverdue: () => void }) {
  const t = useTranslations("pages.letter-register.execution");
  const [today] = useState(() => isoDay(new Date()));
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const ready = from !== "" && to !== "" && from <= to;
  const report = useLetterExecution(from, to, ready);

  return (
    <div className="flex flex-col gap-8">
      <div className="grid max-w-md grid-cols-2 items-start gap-4">
        <InputField
          id="execution-from"
          type="date"
          label={t("from")}
          value={from}
          onValue={setFrom}
          error={from && to && from > to ? t("wrongPeriod") : undefined}
        />
        <InputField id="execution-to" type="date" label={t("to")} value={to} onValue={setTo} />
      </div>
      <QueryState query={report}>
        {(data) => (
          <>
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl px-5 py-4",
                data.overdue > 0 ? "bg-danger-soft" : "bg-success-soft",
              )}
            >
              <p
                className={cn(
                  "text-lg font-semibold",
                  data.overdue > 0 ? "text-fg-danger" : "text-fg",
                )}
              >
                {t("overdueNow", { count: data.overdue })}
              </p>
              {data.overdue > 0 ? (
                <Button type="button" variant="outline" size="sm" onClick={onShowOverdue}>
                  {t("show")}
                </Button>
              ) : null}
            </div>
            <section aria-labelledby="execution-figures" className="flex flex-col gap-3">
              <h2 id="execution-figures" className="text-lg font-semibold text-fg">
                {t("figures")}
              </h2>
              <FigureTiles
                label={t("figures")}
                items={figures.map((name) => ({ key: name, label: t(name), value: data[name] }))}
              />
            </section>
            <Panel id="execution-people" title={t("people")} icon={Users}>
              {data.people.length > 0 ? (
                <FactTable
                  caption={t("people")}
                  columns={[
                    { title: t("columns.name") },
                    { title: t("columns.total"), number: true },
                    { title: t("columns.on_time"), number: true },
                    { title: t("columns.late"), number: true },
                    { title: t("columns.overdue"), number: true },
                  ]}
                  rows={data.people.map((person, index) => ({
                    key: `${String(index)}-${person.name}`,
                    cells: [
                      person.name,
                      person.total,
                      person.on_time,
                      person.late,
                      <span
                        key="overdue"
                        className={cn(person.overdue > 0 && "font-semibold text-fg-danger")}
                      >
                        {person.overdue}
                      </span>,
                    ],
                  }))}
                />
              ) : (
                <p className="text-sm text-fg-muted">{t("nobody")}</p>
              )}
            </Panel>
          </>
        )}
      </QueryState>
    </div>
  );
}
