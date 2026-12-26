"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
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
import { Breadcrumbs, Button, PageHeader, QueryState } from "@/shared/ui";
import { LetterFacts } from "./letter-facts";
import { LetterResolutions } from "./letter-resolutions";

type Area = "analyst" | "board" | "admin";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-lg font-semibold text-fg">
        {title}
      </h2>
      {children}
    </section>
  );
}

function LetterCard({ letter, area }: { letter: Letter; area: Area }) {
  const t = useTranslations("pages.letter-card");
  const router = useRouter();

  return (
    <div className="grid max-w-[70rem] gap-x-8 gap-y-6 @min-[64rem]:grid-cols-[minmax(0,1fr)_18rem]">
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
      <aside className="flex h-fit flex-col gap-4 rounded-2xl border border-line bg-surface p-5 @min-[64rem]:col-start-2 @min-[64rem]:row-start-2">
        <p className="text-sm text-fg">{t(`next.${letter.status}`)}</p>
        <LetterActions
          letter={letter}
          withApplications={area === "analyst"}
          onReplied={(reply) => {
            router.push(`/${area}/letters/${reply.id}`);
          }}
        />
      </aside>
      <div className="flex min-w-0 flex-col gap-8 @min-[64rem]:col-start-1 @min-[64rem]:row-start-2">
        <LetterFacts letter={letter} area={area} />
        {letter.note ? (
          <Section id="letter-note" title={t("note")}>
            <p className="break-words whitespace-pre-line text-fg">{letter.note}</p>
          </Section>
        ) : null}
        <Section id="letter-body" title={t("body")}>
          {letter.body ? (
            <>
              <p className="break-words whitespace-pre-line text-fg">{letter.body}</p>
              {letter.direction === "outgoing" ? (
                <Button asChild variant="outline" size="sm" className="w-fit">
                  <a href={letterWordUrl(letter.id)}>{t("word")}</a>
                </Button>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-fg-muted">{t("noBody")}</p>
          )}
        </Section>
        {letter.resolutions.length > 0 ? (
          <Section id="letter-resolutions" title={t("resolutions.title")}>
            <LetterResolutions resolutions={letter.resolutions} />
          </Section>
        ) : null}
        {letter.approvals.length > 0 ? (
          <Section id="letter-approvals" title={t("approvals")}>
            <LetterApprovals label={t("approvals")} approvals={letter.approvals} />
          </Section>
        ) : null}
        {letter.past_approvals.length > 0 ? (
          <Section id="letter-past" title={t("pastApprovals")}>
            <LetterApprovals label={t("pastApprovals")} approvals={letter.past_approvals} />
          </Section>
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
