"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useLetterExecution } from "@/entities/letter";
import { cn, isoDay } from "@/shared/lib";
import { Button, FactTable, InputField, QueryState } from "@/shared/ui";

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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 @min-[40rem]:grid-cols-4">
                {figures.map((name) => (
                  <div key={name} className="flex flex-col-reverse justify-end gap-0.5">
                    <dt className="text-sm text-fg-muted">{t(name)}</dt>
                    <dd className="text-2xl font-semibold text-fg tabular-nums">{data[name]}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section aria-labelledby="execution-people" className="flex flex-col gap-3">
              <h2 id="execution-people" className="text-lg font-semibold text-fg">
                {t("people")}
              </h2>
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
            </section>
          </>
        )}
      </QueryState>
    </div>
  );
}
