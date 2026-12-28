"use client";

import { useLocale, useTranslations } from "next-intl";
import { AssignmentMark, useAssignment, type Assignment } from "@/entities/assignment";
import { AssignmentActions } from "@/features/assignment-manage";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, dayFormat } from "@/shared/lib";
import { ErrorState, insetClass, LoadingState, Sheet } from "@/shared/ui";

function Words({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <p className="break-words whitespace-pre-line text-fg">{text}</p>
    </div>
  );
}

function Details({ assignment, cards }: { assignment: Assignment; cards: string | null }) {
  const t = useTranslations("pages.staff-assignments");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const facts = [
    { label: t("facts.author"), value: assignment.author_name },
    {
      label: t("facts.assignee"),
      value: assignment.instead_of
        ? t("instead", { name: assignment.assignee_name })
        : assignment.assignee_name,
    },
    { label: t("facts.due"), value: day(assignment.due_on) },
    { label: t("facts.given"), value: moment.format(new Date(assignment.created_at)) },
    ...(assignment.done_at
      ? [
          {
            label: t("facts.done"),
            value: `${moment.format(new Date(assignment.done_at))}, ${assignment.done_by_name ?? ""}`,
          },
        ]
      : []),
    ...(assignment.closed_at
      ? [{ label: t("facts.closed"), value: moment.format(new Date(assignment.closed_at)) }]
      : []),
  ];
  const application = assignment.application;

  return (
    <div className="flex flex-col gap-6">
      <AssignmentMark status={assignment.status} />
      <p className="text-lg leading-7 font-semibold break-words whitespace-pre-line text-fg">
        {assignment.text}
      </p>
      <dl className={cn(insetClass, "flex flex-col gap-2.5 text-sm")}>
        {facts.map((fact) => (
          <div key={fact.label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
            <dt className="text-fg-muted">{fact.label}</dt>
            <dd className="break-words text-fg">{fact.value}</dd>
          </div>
        ))}
        {application ? (
          <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
            <dt className="text-fg-muted">{t("facts.application")}</dt>
            <dd className="break-words text-fg">
              {cards ? (
                <Link
                  href={`${cards}/${application.id}`}
                  className="font-semibold text-fg-brand underline underline-offset-4"
                >
                  {application.title ?? application.number}
                </Link>
              ) : (
                (application.title ?? application.number)
              )}
            </dd>
          </div>
        ) : null}
      </dl>
      {assignment.report ? <Words title={t("report")} text={assignment.report} /> : null}
      {assignment.note ? (
        <Words
          title={t(assignment.status === "cancelled" ? "reason" : "note")}
          text={assignment.note}
        />
      ) : null}
      <AssignmentActions assignment={assignment} />
    </div>
  );
}

interface AssignmentDetailsProps {
  id: string | null;
  cards: string | null;
  onClose: () => void;
}

export function AssignmentDetails({ id, cards, onClose }: AssignmentDetailsProps) {
  const t = useTranslations("pages.staff-assignments");
  const assignment = useAssignment(id);

  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={t("details")}
      closeLabel={t("close")}
    >
      {assignment.data ? (
        <Details key={assignment.data.id} assignment={assignment.data} cards={cards} />
      ) : assignment.isError ? (
        <ErrorState
          error={assignment.error}
          onRetry={() => {
            void assignment.refetch();
          }}
        />
      ) : (
        <LoadingState rows={3} label={t("loading")} />
      )}
    </Sheet>
  );
}
