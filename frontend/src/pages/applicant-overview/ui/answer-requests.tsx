"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ApplicationListItem } from "@/entities/application";
import { useInfoRequests } from "@/entities/info-request";
import { INFO_RESPONSE_ID } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Button, darkSlabClass, StateGlyph } from "@/shared/ui";

export function AnswerRequests({ items }: { items: ApplicationListItem[] }) {
  const t = useTranslations("pages.applicant-overview");

  return (
    <section
      aria-labelledby="need-answer-title"
      className={cn(darkSlabClass, "flex flex-col gap-5 p-5 @min-[40rem]:p-7")}
    >
      <h2
        id="need-answer-title"
        className="flex items-center gap-3 font-serif text-2xl leading-8 font-semibold"
      >
        <StateGlyph tone="warning" state="attention" className="size-7" />
        {t("needAnswer")}
      </h2>
      <ul data-row="2" className="card-grid grid gap-4">
        {items.map((item) => (
          <AnswerRequest key={item.id} item={item} />
        ))}
      </ul>
    </section>
  );
}

function AnswerRequest({ item }: { item: ApplicationListItem }) {
  const t = useTranslations("pages.applicant-overview");
  const locale = useLocale();
  const requests = useInfoRequests(item.id);
  const date = dateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const open = requests.data?.find((request) => request.status === "open");
  const title = item.title ?? item.number ?? "";

  return (
    <li className="flex flex-col justify-between gap-5 rounded-lg border border-fg-on-inverse/20 bg-fg-on-inverse/8 p-5">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex flex-wrap items-baseline justify-between gap-x-4">
          <span className="font-semibold break-words">{title}</span>
          {item.number ? (
            <span className="text-sm whitespace-nowrap text-fg-on-inverse-muted">
              {item.number}
            </span>
          ) : null}
        </p>
        {open ? <p className="line-clamp-3 text-lg break-words">{open.message}</p> : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-highlight">
          {open?.due_at ? t("answerDue", { date: date.format(new Date(open.due_at)) }) : null}
        </p>
        <Button
          asChild
          size="lg"
          className="bg-highlight text-fg-on-highlight hover:bg-highlight/85 active:bg-highlight/75"
        >
          <Link
            href={`/applicant/applications/${item.id}#${INFO_RESPONSE_ID}`}
            aria-label={t("answerTo", { title })}
          >
            {t("answer")}
          </Link>
        </Button>
      </div>
    </li>
  );
}
