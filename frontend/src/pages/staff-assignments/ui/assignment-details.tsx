"use client";

import { ArrowDown, ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { AssignmentMark, useAssignment, type Assignment } from "@/entities/assignment";
import { AssignmentActions } from "@/features/assignment-manage";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat, dayFormat } from "@/shared/lib";
import {
  Avatar,
  coverLinkClass,
  ErrorState,
  liftClass,
  LoadingState,
  Sheet,
  Stepper,
  surfaceClass,
  tileClass,
  wellClass,
  type StepperState,
} from "@/shared/ui";

const hasActions = (item: Assignment) => item.can_finish || item.can_judge || item.can_cancel;

function Words({ title, text }: { title: string; text: string }) {
  return (
    <div className={cn(tileClass, "flex flex-col gap-1.5")}>
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      <p className="break-words whitespace-pre-line text-fg">{text}</p>
    </div>
  );
}

function Person({ role, name }: { role: string; name: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <dt className="sr-only">{role}</dt>
      <Avatar name={name} className="size-11 bg-inverse text-fg-on-inverse shadow-disc" />
      <dd className="flex min-w-0 flex-col">
        <span aria-hidden="true" className="text-sm text-fg-muted">
          {role}
        </span>
        <span className="font-semibold break-words text-fg">{name}</span>
      </dd>
    </div>
  );
}

function stepsOf(assignment: Assignment): StepperState[] {
  switch (assignment.status) {
    case "accepted":
      return ["done", "done", "done"];
    case "cancelled":
      return ["done", assignment.done_at ? "done" : "closed", "closed"];
    case "done":
      return ["done", "done", "current"];
    default:
      return ["done", assignment.is_overdue ? "late" : "current", "ahead"];
  }
}

function Details({ assignment, cards }: { assignment: Assignment; cards: string | null }) {
  const t = useTranslations("pages.staff-assignments");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const active = assignment.status === "open" || assignment.status === "returned";
  const states = stepsOf(assignment);
  const due = t(assignment.is_overdue && active ? "overdue" : "until", {
    date: day(assignment.due_on),
  });
  const application = assignment.application;
  const [task, ...context] = assignment.text.split(/\n{2,}/);
  const steps = [
    { key: "given", name: "given", at: assignment.created_at, words: null },
    {
      key: "done",
      name: active ? "doneAhead" : "done",
      at: active ? null : assignment.done_at,
      words: active ? due : null,
    },
    {
      key: "closed",
      name: assignment.closed_at ? "closed" : "closedAhead",
      at: assignment.closed_at,
      words: null,
    },
  ] as const;

  return (
    <div className="flex flex-col gap-4">
      <section className={cn(surfaceClass, "flex flex-col gap-4 p-5")}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <AssignmentMark status={assignment.status} />
          <span
            className={cn(
              "min-w-0 font-serif text-lg font-semibold break-words",
              assignment.is_overdue && active ? "text-fg-danger" : "text-fg",
            )}
          >
            {due}
          </span>
        </div>
        <p className="font-serif text-[1.375rem] leading-8 font-semibold break-words whitespace-pre-line text-fg">
          {task}
        </p>
        {context.length > 0 ? (
          <p className="break-words whitespace-pre-line text-fg-muted">{context.join("\n\n")}</p>
        ) : null}
        <dl className={cn(wellClass, "flex flex-col gap-3")}>
          <Person role={t("facts.author")} name={assignment.author_name} />
          <ArrowDown aria-hidden="true" className="ml-3 size-5 text-fg-brand" />
          <Person
            role={t("facts.assignee")}
            name={
              assignment.instead_of
                ? t("instead", { name: assignment.assignee_name })
                : assignment.assignee_name
            }
          />
        </dl>
      </section>
      {assignment.report ? <Words title={t("report")} text={assignment.report} /> : null}
      {assignment.note ? (
        <Words
          title={t(assignment.status === "cancelled" ? "reason" : "note")}
          text={assignment.note}
        />
      ) : null}
      {application ? (
        <div
          className={cn(
            surfaceClass,
            cards && liftClass,
            "relative flex items-center justify-between gap-4 p-5",
          )}
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm text-fg-muted">{t("facts.application")}</span>
            {cards ? (
              <Link
                href={`${cards}/${application.id}`}
                className={cn(coverLinkClass, "font-semibold break-words text-fg")}
              >
                {application.title ?? application.number}
              </Link>
            ) : (
              <span className="font-semibold break-words text-fg">
                {application.title ?? application.number}
              </span>
            )}
          </div>
          {cards ? (
            <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-fg-brand" />
          ) : null}
        </div>
      ) : null}
      <section className={cn(surfaceClass, "p-5")}>
        <Stepper
          label={t("steps.label")}
          vertical
          items={steps.map((step, index) => ({
            key: step.key,
            state: states[index] ?? "ahead",
            name: t(`steps.${step.name}`),
            note:
              step.words ??
              (step.at
                ? [
                    moment.format(new Date(step.at)),
                    step.key === "done" ? assignment.done_by_name : null,
                  ]
                    .filter(Boolean)
                    .join(", ")
                : null),
          }))}
        />
      </section>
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
      footer={
        assignment.data && hasActions(assignment.data) ? (
          <AssignmentActions key={assignment.data.id} assignment={assignment.data} />
        ) : null
      }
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
