"use client";

import { BellRing } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ApplicationListItem } from "@/entities/application";
import { useInfoRequests } from "@/entities/info-request";
import { INFO_RESPONSE_ID } from "@/features/info-request";
import { Link } from "@/shared/i18n";
import { dateTimeFormat } from "@/shared/lib";
import { Button } from "@/shared/ui";

export function AnswerRequests({ items }: { items: ApplicationListItem[] }) {
  const t = useTranslations("pages.applicant-overview");

  return (
    <section
      aria-labelledby="need-answer-title"
      className="flex flex-col gap-4 rounded-2xl bg-warning-soft p-5"
    >
      <h2
        id="need-answer-title"
        className="flex items-center gap-2.5 text-lg font-semibold text-fg-warning"
      >
        <BellRing aria-hidden="true" className="size-5" />
        {t("needAnswer")}
      </h2>
      <ul className="flex flex-col gap-5">
        {items.map((item, index) => (
          <AnswerRequest key={item.id} item={item} primary={index === 0} />
        ))}
      </ul>
    </section>
  );
}

function AnswerRequest({ item, primary }: { item: ApplicationListItem; primary: boolean }) {
  const t = useTranslations("pages.applicant-overview");
  const locale = useLocale();
  const requests = useInfoRequests(item.id);
  const date = dateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const open = requests.data?.find((request) => request.status === "open");
  const title = item.title ?? item.number ?? "";

  return (
    <li className="flex flex-col gap-3 @min-[48rem]:flex-row @min-[48rem]:items-end @min-[48rem]:justify-between @min-[48rem]:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold text-fg">
          {title}
          {item.number ? (
            <span className="font-normal text-fg-muted">
              {" "}
              · <span className="whitespace-nowrap">{item.number}</span>
            </span>
          ) : null}
        </p>
        {open ? <p className="line-clamp-3 break-words text-fg">{open.message}</p> : null}
        {open?.due_at ? (
          <p className="text-sm font-medium text-fg-warning">
            {t("answerDue", { date: date.format(new Date(open.due_at)) })}
          </p>
        ) : null}
      </div>
      <Button asChild variant={primary ? "default" : "outline"} className="shrink-0">
        <Link
          href={`/applicant/applications/${item.id}#${INFO_RESPONSE_ID}`}
          aria-label={t("answerTo", { title })}
        >
          {t("answer")}
        </Link>
      </Button>
    </li>
  );
}
