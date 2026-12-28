"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  AssignmentMark,
  useAssignments,
  type Assignment,
  type AssignmentBox,
  type AssignmentState,
} from "@/entities/assignment";
import { useCurrentSession } from "@/entities/session";
import { AssignmentSheet } from "@/features/assignment-manage";
import { usePathname, useRouter } from "@/shared/i18n";
import { cn, dayFormat } from "@/shared/lib";
import {
  Button,
  coverLinkClass,
  DayLeaf,
  EmptyState,
  ErrorState,
  liftClass,
  LoadingState,
  PageHeader,
  Pager,
  riseStyle,
  surfaceClass,
  TabPanel,
  Tabs,
  ToggleChip,
} from "@/shared/ui";
import { AssignmentDetails } from "./assignment-details";

interface RowProps {
  assignment: Assignment;
  box: AssignmentBox;
  state: AssignmentState;
  index: number;
  onOpen: () => void;
}

function AssignmentRow({ assignment, box, state, index, onOpen }: RowProps) {
  const t = useTranslations("pages.staff-assignments");
  const day = dayFormat(useLocale(), { dateStyle: "medium" });
  const application = assignment.application;
  const person =
    box === "mine"
      ? t("from", { name: assignment.author_name })
      : t("to", { name: assignment.assignee_name });
  const facts = [
    person,
    assignment.instead_of ? t("instead", { name: assignment.instead_of }) : null,
    application ? (application.title ?? application.number) : null,
  ];

  return (
    <li className="rise flex" style={riseStyle(index)}>
      <article
        className={cn(surfaceClass, liftClass, "group relative flex w-full items-start gap-4 p-5")}
      >
        <DayLeaf
          date={new Date(assignment.due_on)}
          timeZone="UTC"
          tone={assignment.is_overdue ? "late" : state === "closed" ? "calm" : "brand"}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <p
              data-overdue={assignment.is_overdue}
              className={cn(
                "text-sm",
                assignment.is_overdue ? "font-semibold text-fg-danger" : "text-fg-muted",
              )}
            >
              {assignment.is_overdue
                ? t("overdue", { date: day(assignment.due_on) })
                : t("until", { date: day(assignment.due_on) })}
            </p>
            <AssignmentMark status={assignment.status} />
          </div>
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              coverLinkClass,
              "line-clamp-3 w-fit max-w-full cursor-pointer text-left font-semibold break-words text-fg transition-colors duration-(--duration-fast) group-hover:text-fg-brand",
            )}
          >
            {assignment.text}
          </button>
          <p className="text-sm break-words text-fg-muted">{facts.filter(Boolean).join(" · ")}</p>
        </div>
      </article>
    </li>
  );
}

interface ListProps {
  box: AssignmentBox;
  state: AssignmentState;
  onOpen: (id: string) => void;
}

function AssignmentRows({ box, state, onOpen }: ListProps) {
  const t = useTranslations("pages.staff-assignments");
  const [page, setPage] = useState(1);
  const list = useAssignments(box, state, page);

  if (list.isPending) {
    return <LoadingState rows={3} label={t("loading")} />;
  }
  if (list.isError) {
    return (
      <ErrorState
        error={list.error}
        onRetry={() => {
          void list.refetch();
        }}
      />
    );
  }
  const { items, total, page_size: size } = list.data;
  const pages = Math.max(Math.ceil(total / size), 1);
  if (total === 0) {
    const kind = state === "closed" ? "closed" : box;
    return <EmptyState title={t(`empty.${kind}`)} description={t(`emptyHint.${kind}`)} />;
  }
  return (
    <div className="flex flex-col gap-5">
      <ul className="grid gap-4 @min-[64rem]:grid-cols-2">
        {items.map((item, index) => (
          <AssignmentRow
            key={item.id}
            assignment={item}
            box={box}
            state={state}
            index={index}
            onOpen={() => {
              onOpen(item.id);
            }}
          />
        ))}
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
}

export function StaffAssignmentsPage() {
  const t = useTranslations("pages.staff-assignments");
  const router = useRouter();
  const pathname = usePathname();
  const opened = useSearchParams()?.get("open") ?? null;
  const role = useCurrentSession().data?.user.role;
  const [box, setBox] = useState<AssignmentBox>("mine");
  const [closed, setClosed] = useState(false);
  const [giving, setGiving] = useState(false);
  const waiting = useAssignments("mine", "active", 1).data?.waiting;
  const state: AssignmentState = closed ? "closed" : "active";
  const cards = role === "analyst" || role === "board" ? `/${role}/applications` : null;

  return (
    <div className="flex max-w-[80rem] flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={waiting === undefined ? undefined : t("lead", { count: waiting })}
        actions={
          <Button
            type="button"
            onClick={() => {
              setGiving(true);
            }}
          >
            <Plus aria-hidden="true" />
            {t("give")}
          </Button>
        }
      />
      <div className="flex flex-col gap-5">
        <Tabs
          label={t("tabs.label")}
          tabs={[
            { id: "mine", label: t("tabs.mine") },
            { id: "given", label: t("tabs.given") },
          ]}
          value={box}
          onChange={setBox}
        />
        <TabPanel id={box}>
          <div className="flex flex-col gap-4">
            <ToggleChip pressed={closed} onPressedChange={setClosed} className="w-fit">
              {t("closed")}
            </ToggleChip>
            <AssignmentRows
              key={`${box}-${state}`}
              box={box}
              state={state}
              onOpen={(id) => {
                router.replace(`${pathname}?open=${id}`);
              }}
            />
          </div>
        </TabPanel>
      </div>
      <AssignmentDetails
        id={opened}
        cards={cards}
        onClose={() => {
          router.replace(pathname);
        }}
      />
      <AssignmentSheet open={giving} onOpenChange={setGiving} />
    </div>
  );
}
