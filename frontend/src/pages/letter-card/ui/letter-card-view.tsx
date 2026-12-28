"use client";

import { FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  LetterApprovals,
  LetterBoundary,
  letterFileUrl,
  LetterMark,
  letterWordUrl,
  useLetter,
  type Letter,
} from "@/entities/letter";
import { LetterActions } from "@/features/letter-process";
import { useRouter } from "@/shared/i18n";
import { cn, dayFormat } from "@/shared/lib";
import { Breadcrumbs, Button, Panel, QueryState, RecordHeader, tileClass } from "@/shared/ui";
import { LetterFacts } from "./letter-facts";
import { LetterResolutions } from "./letter-resolutions";

type Area = "analyst" | "board" | "admin";

function LetterCard({ letter, area }: { letter: Letter; area: Area }) {
  const t = useTranslations("pages.letter-card");
  const router = useRouter();

  const locale = useLocale();
  const day = dayFormat(locale);
  const incoming = letter.direction === "incoming";
  const figures = [
    {
      key: "party",
      label: t(incoming ? "facts.from" : "facts.to"),
      value: letter.counterparty,
    },
    ...(letter.registered_on
      ? [
          {
            key: "date",
            label: t(incoming ? "facts.registered" : "facts.sent"),
            value: day(letter.registered_on),
          },
        ]
      : []),
    ...(letter.their_number
      ? [{ key: "theirs", label: t("facts.theirs"), value: letter.their_number }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      <RecordHeader
        breadcrumbs={
          <Breadcrumbs
            items={[{ label: t("register"), href: `/${area}/letters` }]}
            current={letter.number ?? t("noNumber")}
          />
        }
        title={letter.subject}
        meta={
          <>
            <LetterMark status={letter.status} inverse />
            <span>{letter.number ?? t("noNumber")}</span>
          </>
        }
        figures={figures}
        figuresLabel={t("facts.title")}
      />
      <div className="grid gap-5 @min-[64rem]:grid-cols-[minmax(0,1fr)_23rem]">
        <aside className="flex h-fit flex-col gap-5 @min-[64rem]:col-start-2 @min-[64rem]:row-start-1">
          <Panel id="letter-next" title={t("nextTitle")}>
            <p className="text-fg">{t(`next.${letter.status}`)}</p>
            <LetterActions
              letter={letter}
              withApplications={area === "analyst"}
              onReplied={(reply) => {
                router.push(`/${area}/letters/${reply.id}`);
              }}
            />
          </Panel>
          <Panel id="letter-facts" title={t("facts.title")}>
            <LetterFacts letter={letter} area={area} />
            <div className="border-t border-line pt-4">
              <LetterBoundary />
            </div>
          </Panel>
        </aside>
        <div className="flex min-w-0 flex-col gap-5 @min-[64rem]:col-start-1 @min-[64rem]:row-start-1">
          <Panel id="letter-body" title={t("body")} bodyClassName="gap-6">
            {letter.body ? (
              <p className="max-w-[70ch] text-[1.0625rem] leading-8 break-words whitespace-pre-line text-fg">
                {letter.body}
              </p>
            ) : (
              <p className="text-fg-muted">{t("noBody")}</p>
            )}
            {letter.file_name ? (
              <div className={cn(tileClass, "flex flex-wrap items-center gap-4")}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-inverse text-fg-on-inverse">
                  <FileText aria-hidden="true" className="size-6" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm text-fg-muted">{t("facts.file")}</span>
                  <a
                    href={letterFileUrl(letter.id)}
                    className="font-semibold break-words text-fg-brand underline decoration-transparent underline-offset-4 transition-colors duration-(--duration-fast) hover:decoration-current"
                  >
                    {letter.file_name}
                  </a>
                </span>
              </div>
            ) : null}
            {letter.body && letter.direction === "outgoing" ? (
              <Button asChild variant="outline" className="w-fit">
                <a href={letterWordUrl(letter.id)}>{t("word")}</a>
              </Button>
            ) : null}
          </Panel>
          {letter.note ? (
            <Panel id="letter-note" title={t("note")}>
              <p className="break-words whitespace-pre-line text-fg">{letter.note}</p>
            </Panel>
          ) : null}
          {letter.resolutions.length > 0 ? (
            <Panel id="letter-resolutions" title={t("resolutions.title")}>
              <LetterResolutions resolutions={letter.resolutions} />
            </Panel>
          ) : null}
          {letter.approvals.length > 0 ? (
            <Panel id="letter-approvals" title={t("approvals")}>
              <LetterApprovals label={t("approvals")} approvals={letter.approvals} />
            </Panel>
          ) : null}
          {letter.past_approvals.length > 0 ? (
            <Panel id="letter-past" title={t("pastApprovals")}>
              <LetterApprovals label={t("pastApprovals")} approvals={letter.past_approvals} />
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function LetterCardView({ letterId, area }: { letterId: string; area: Area }) {
  const letter = useLetter(letterId);
  return (
    <QueryState query={letter} rows={6}>
      {(data) => <LetterCard letter={data} area={area} />}
    </QueryState>
  );
}
