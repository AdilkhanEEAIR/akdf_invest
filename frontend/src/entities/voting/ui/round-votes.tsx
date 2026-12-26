"use client";

import { Ban, Check, CircleSlash, Hourglass, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import { useRejectionReasons } from "../api/voting-api";
import type { VotingRound } from "../model/schema";

const marks = {
  for: { icon: Check, tone: "text-fg-success" },
  against: { icon: X, tone: "text-fg-danger" },
  abstain: { icon: CircleSlash, tone: "text-fg-muted" },
  recused: { icon: Ban, tone: "text-fg-warning" },
  none: { icon: Hourglass, tone: "text-fg-muted" },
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
    <ul className="flex flex-col divide-y divide-line text-sm">
      {round.members.map((member) => {
        const vote = votes.find((item) => item.voter_id === member.user_id);
        const choice = vote?.choice ?? "none";
        const { icon: Icon, tone } = marks[choice];
        const reason = reasons.data?.find((item) => item.code === vote?.reason_code)?.name;
        return (
          <li key={member.user_id} className="flex flex-col gap-1 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-medium break-words text-fg">{member.full_name}</span>
              <span className={cn("inline-flex shrink-0 items-center gap-1.5 font-medium", tone)}>
                <Icon aria-hidden="true" className="size-4" />
                {t(`choices.${choice}`)}
              </span>
            </div>
            {reason ? <p className="text-fg">{reason}</p> : null}
            {vote?.comment ? (
              <p className="whitespace-pre-line text-fg-muted">{vote.comment}</p>
            ) : null}
            {vote?.dissent ? (
              <p className="rounded-lg bg-sunken p-3 break-words whitespace-pre-line text-fg">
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
