"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { StateGlyph, tileClass, wellClass } from "@/shared/ui";
import { useRejectionReasons } from "../api/voting-api";
import type { VotingRound } from "../model/schema";

const marks = {
  for: { tone: "good", state: "done" },
  against: { tone: "bad", state: "failed" },
  abstain: { tone: "none", state: "failed" },
  recused: { tone: "warning", state: "attention" },
  none: { tone: "none", state: 0 },
} as const;

export function RoundVotes({ round }: { round: VotingRound }) {
  const t = useTranslations("entities.voting");
  const locale = useLocale();
  const reasons = useRejectionReasons(locale);

  if (round.votes === null) {
    return null;
  }
  const votes = round.votes;
  return (
    <ul className="flex flex-col gap-2.5 text-sm">
      {round.members.map((member) => {
        const vote = votes.find((item) => item.voter_id === member.user_id);
        const choice = vote?.choice ?? "none";
        const reason = reasons.data?.find((item) => item.code === vote?.reason_code)?.name;
        return (
          <li key={member.user_id} className={cn(tileClass, "flex flex-col gap-1 px-4 py-3")}>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-medium break-words text-fg">{member.full_name}</span>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-fg">
                <StateGlyph {...marks[choice]} />
                {t(`choices.${choice}`)}
              </span>
            </div>
            {reason ? <p className="text-fg">{reason}</p> : null}
            {vote?.comment ? (
              <p className="whitespace-pre-line text-fg-muted">{vote.comment}</p>
            ) : null}
            {vote?.dissent ? (
              <p className={cn(wellClass, "p-3 break-words whitespace-pre-line text-fg")}>
                <span className="block font-semibold">{t("dissent")}</span>
                {vote.dissent}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
