"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { letterFileUrl, type Letter, type LinkedLetter } from "@/entities/letter";
import { Link } from "@/shared/i18n";
import { dateTimeFormat, dayFormat } from "@/shared/lib";

const linkClass =
  "font-semibold break-words text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current";

interface LetterFactsProps {
  letter: Letter;
  area: "analyst" | "board" | "admin";
}

export function LetterFacts({ letter, area }: LetterFactsProps) {
  const t = useTranslations("pages.letter-card");
  const locale = useLocale();
  const day = dayFormat(locale);
  const moment = dateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const incoming = letter.direction === "incoming";
  const application = letter.application;
  const linked = (item: LinkedLetter) => (
    <Link key={item.id} href={`/${area}/letters/${item.id}`} className={linkClass}>
      {[item.number ?? t("noNumber"), item.subject].join(" · ")}
    </Link>
  );
  const rows: { label: string; value: ReactNode }[] = [
    { label: t(incoming ? "facts.from" : "facts.to"), value: letter.counterparty },
  ];
  if (letter.registered_on) {
    rows.push({
      label: t(incoming ? "facts.registered" : "facts.sent"),
      value: day(letter.registered_on),
    });
  }
  if (letter.their_number || letter.their_date) {
    rows.push({
      label: t("facts.theirs"),
      value: [letter.their_number, letter.their_date ? day(letter.their_date) : null]
        .filter(Boolean)
        .join(", "),
    });
  }
  if (application) {
    const name = [application.number, application.title].filter(Boolean).join(" · ");
    rows.push({
      label: t("facts.application"),
      value:
        area === "admin" ? (
          name
        ) : (
          <Link href={`/${area}/applications/${application.id}`} className={linkClass}>
            {name}
          </Link>
        ),
    });
  }
  if (letter.reply_to) {
    rows.push({ label: t("facts.replyTo"), value: linked(letter.reply_to) });
  }
  if (letter.replies.length > 0) {
    rows.push({
      label: t("facts.replies"),
      value: <span className="flex flex-col gap-1">{letter.replies.map(linked)}</span>,
    });
  }
  if (letter.file_name) {
    rows.push({
      label: t("facts.file"),
      value: (
        <a href={letterFileUrl(letter.id)} className={linkClass}>
          {letter.file_name}
        </a>
      ),
    });
  }
  rows.push({
    label: t("facts.author"),
    value: `${letter.created_by}, ${moment.format(new Date(letter.created_at))}`,
  });

  return (
    <dl className="flex flex-col text-sm">
      {rows.map((row) => (
        <div
          key={row.label}
          className="grid gap-x-4 gap-y-0.5 border-t border-line py-2.5 first:border-t-0 first:pt-0 last:pb-0 @min-[36rem]:grid-cols-[10rem_minmax(0,1fr)]"
        >
          <dt className="text-fg-muted">{row.label}</dt>
          <dd className="min-w-0 break-words text-fg">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
