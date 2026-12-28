"use client";

import { FileText, History, Mail, Stamp, StickyNote, UserCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  LetterApprovals,
  LetterBoundary,
  LetterMark,
  letterWordUrl,
  useLetter,
  type Letter,
} from "@/entities/letter";
import { LetterActions } from "@/features/letter-process";
import { useRouter } from "@/shared/i18n";
import { Breadcrumbs, Button, PageHeader, Panel, QueryState } from "@/shared/ui";
import { LetterFacts } from "./letter-facts";
import { LetterResolutions } from "./letter-resolutions";

type Area = "analyst" | "board" | "admin";

function LetterCard({ letter, area }: { letter: Letter; area: Area }) {
  const t = useTranslations("pages.letter-card");
  const router = useRouter();

  return (
    <div className="grid max-w-[80rem] gap-x-6 gap-y-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex flex-col gap-2 @min-[64rem]:col-span-2">
        <PageHeader
          breadcrumbs={
            <Breadcrumbs
              items={[{ label: t("register"), href: `/${area}/letters` }]}
              current={letter.number ?? t("noNumber")}
            />
          }
          title={letter.subject}
          meta={<LetterMark status={letter.status} />}
        />
        <LetterBoundary />
      </div>
      <aside className="flex h-fit flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm @min-[64rem]:col-start-2 @min-[64rem]:row-start-2">
        <p className="text-sm text-fg">{t(`next.${letter.status}`)}</p>
        <LetterActions
          letter={letter}
          withApplications={area === "analyst"}
          onReplied={(reply) => {
            router.push(`/${area}/letters/${reply.id}`);
          }}
        />
      </aside>
      <div className="flex min-w-0 flex-col gap-4 @min-[64rem]:col-start-1 @min-[64rem]:row-start-2">
        <Panel id="letter-facts" title={t("facts.title")} icon={Mail}>
          <LetterFacts letter={letter} area={area} />
        </Panel>
        {letter.note ? (
          <Panel id="letter-note" title={t("note")} icon={StickyNote}>
            <p className="break-words whitespace-pre-line text-fg">{letter.note}</p>
          </Panel>
        ) : null}
        <Panel id="letter-body" title={t("body")} icon={FileText}>
          {letter.body ? (
            <>
              <p className="leading-relaxed break-words whitespace-pre-line text-fg">
                {letter.body}
              </p>
              {letter.direction === "outgoing" ? (
                <Button asChild variant="outline" size="sm" className="w-fit">
                  <a href={letterWordUrl(letter.id)}>{t("word")}</a>
                </Button>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-fg-muted">{t("noBody")}</p>
          )}
        </Panel>
        {letter.resolutions.length > 0 ? (
          <Panel id="letter-resolutions" title={t("resolutions.title")} icon={Stamp}>
            <LetterResolutions resolutions={letter.resolutions} />
          </Panel>
        ) : null}
        {letter.approvals.length > 0 ? (
          <Panel id="letter-approvals" title={t("approvals")} icon={UserCheck}>
            <LetterApprovals label={t("approvals")} approvals={letter.approvals} />
          </Panel>
        ) : null}
        {letter.past_approvals.length > 0 ? (
          <Panel id="letter-past" title={t("pastApprovals")} icon={History}>
            <LetterApprovals label={t("pastApprovals")} approvals={letter.past_approvals} />
          </Panel>
        ) : null}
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
