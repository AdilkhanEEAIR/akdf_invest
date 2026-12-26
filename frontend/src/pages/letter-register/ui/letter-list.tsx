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
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  NativeSelect,
  Pager,
  ToggleChip,
} from "@/shared/ui";
import type { StaffArea } from "../model/area";

function LetterRow({ letter, area }: { letter: LetterItem; area: StaffArea }) {
  const t = useTranslations("pages.letter-register");
  const day = dayFormat(useLocale(), { dateStyle: "medium" });
  const date = letter.registered_on ?? isoDay(new Date(letter.created_at));

  return (
    <li className="grid gap-x-6 gap-y-2 border-t border-line py-4 @min-[48rem]:grid-cols-[9rem_minmax(0,1fr)_auto] @min-[48rem]:items-start">
      <div className="flex flex-wrap gap-x-3 text-sm @min-[48rem]:flex-col">
        <span className="font-semibold whitespace-nowrap text-fg tabular-nums">
          {letter.number ?? t("noNumber")}
        </span>
        <span className="text-fg-muted">{day(date)}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={`/${area}/letters/${letter.id}`}
          className="w-fit max-w-full rounded-sm font-semibold break-words text-fg underline-offset-4 hover:text-fg-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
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
              "text-sm",
              letter.is_overdue ? "font-semibold text-fg-danger" : "text-fg-muted",
            )}
          >
            {t(letter.is_overdue ? "overdue" : "until", { date: day(letter.due_on) })}
          </p>
        ) : null}
      </div>
      <LetterMark status={letter.status} />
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
          <ul className="flex flex-col border-b border-line">
            {letters.data.items.map((letter) => (
              <LetterRow key={letter.id} letter={letter} area={area} />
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
