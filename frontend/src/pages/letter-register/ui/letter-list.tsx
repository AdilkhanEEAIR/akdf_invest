"use client";

import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  incomingStatuses,
  LetterMark,
  outgoingStatuses,
  useLetters,
  type LetterDirection,
  type LetterItem,
} from "@/entities/letter";
import { Link } from "@/shared/i18n";
import { cn, dayFormat, isoDay } from "@/shared/lib";
import {
  coverLinkClass,
  DayLeaf,
  EmptyState,
  ErrorState,
  Input,
  liftClass,
  LoadingState,
  NativeSelect,
  Pager,
  riseStyle,
  surfaceClass,
  ToggleChip,
} from "@/shared/ui";
import type { StaffArea } from "../model/area";

function LetterRow({
  letter,
  area,
  index,
}: {
  letter: LetterItem;
  area: StaffArea;
  index: number;
}) {
  const t = useTranslations("pages.letter-register");
  const day = dayFormat(useLocale(), { dateStyle: "medium" });
  const date = letter.registered_on ?? isoDay(new Date(letter.created_at));

  return (
    <li className="rise flex" style={riseStyle(index)}>
      <article
        className={cn(surfaceClass, liftClass, "group relative flex w-full items-start gap-4 p-5")}
      >
        <DayLeaf
          date={new Date(date)}
          timeZone="UTC"
          tone={letter.is_overdue ? "late" : letter.number ? "brand" : "calm"}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <p className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="font-semibold whitespace-nowrap text-fg tabular-nums">
                {letter.number ?? t("noNumber")}
              </span>
              <span className="text-fg-muted">{day(date)}</span>
            </p>
            <LetterMark status={letter.status} />
          </div>
          <Link
            href={`/${area}/letters/${letter.id}`}
            className={cn(
              coverLinkClass,
              "w-fit max-w-full font-semibold break-words text-fg transition-colors duration-(--duration-fast) group-hover:text-fg-brand",
            )}
          >
            {letter.subject}
          </Link>
          <p className="text-sm break-words text-fg-muted">
            {t(letter.direction === "incoming" ? "from" : "to", { name: letter.counterparty })}
          </p>
          {letter.due_on ? (
            <p
              data-overdue={letter.is_overdue}
              className={cn(
                "w-fit rounded-lg px-2.5 py-1 text-sm",
                letter.is_overdue
                  ? "bg-danger-soft font-semibold text-fg-danger"
                  : "bg-sunken text-fg-muted",
              )}
            >
              {t(letter.is_overdue ? "overdue" : "until", { date: day(letter.due_on) })}
            </p>
          ) : null}
        </div>
      </article>
    </li>
  );
}

interface LetterListProps {
  area: StaffArea;
  direction: LetterDirection;
  startOverdue?: boolean;
}

export function LetterList({ area, direction, startOverdue = false }: LetterListProps) {
  const t = useTranslations("pages.letter-register");
  const tStatus = useTranslations("entities.letter.statuses");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [overdue, setOverdue] = useState(startOverdue);
  const [page, setPage] = useState(1);
  const letters = useLetters({ direction, status, q, waiting, overdue, page });
  const filtered = q !== "" || status !== "" || waiting || overdue;
  const statuses = direction === "incoming" ? incomingStatuses : outgoingStatuses;
  const pages = letters.data
    ? Math.max(Math.ceil(letters.data.total / letters.data.page_size), 1)
    : 1;

  return (
    <div className="flex flex-col gap-5">
      <div role="search" className="flex flex-wrap items-center gap-3">
        <div className="relative w-full @min-[40rem]:max-w-sm @min-[40rem]:flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
          />
          <Input
            aria-label={t("search")}
            placeholder={t("search")}
            className="pl-9"
            maxLength={100}
            value={q}
            onChange={(event) => {
              setQ(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <NativeSelect
          aria-label={t("status")}
          className="w-full @min-[40rem]:w-52"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">{t("anyStatus")}</option>
          {statuses.map((value) => (
            <option key={value} value={value}>
              {tStatus(value)}
            </option>
          ))}
        </NativeSelect>
        <ToggleChip
          pressed={waiting}
          onPressedChange={(next) => {
            setWaiting(next);
            setPage(1);
          }}
        >
          {t("waiting")}
        </ToggleChip>
        {direction === "incoming" ? (
          <ToggleChip
            pressed={overdue}
            onPressedChange={(next) => {
              setOverdue(next);
              setPage(1);
            }}
          >
            {t("onlyOverdue")}
          </ToggleChip>
        ) : null}
      </div>
      {letters.isPending ? <LoadingState rows={4} label={t("loading")} /> : null}
      {letters.isError ? (
        <ErrorState
          error={letters.error}
          onRetry={() => {
            void letters.refetch();
          }}
        />
      ) : null}
      {letters.data?.total === 0 ? (
        <EmptyState
          title={t(filtered ? "nothingFound" : `empty.${direction}`)}
          description={t(filtered ? "nothingFoundHint" : `emptyHint.${direction}`)}
        />
      ) : null}
      {letters.data && letters.data.total > 0 ? (
        <>
          <ul className="grid gap-4 @min-[64rem]:grid-cols-2">
            {letters.data.items.map((letter, index) => (
              <LetterRow key={letter.id} letter={letter} area={area} index={index} />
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
        </>
      ) : null}
    </div>
  );
}
