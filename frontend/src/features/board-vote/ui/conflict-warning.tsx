"use client";

import { useTranslations } from "next-intl";
import { useCompanyLinks, useRelationText } from "@/entities/company-link";
import { Button } from "@/shared/ui";

interface ConflictWarningProps {
  applicationId: string;
  recused: boolean;
  onRecuse: () => void;
}

export function ConflictWarning({ applicationId, recused, onRecuse }: ConflictWarningProps) {
  const t = useTranslations("features.board-vote.conflict");
  const describe = useRelationText();
  const links = useCompanyLinks(applicationId);
  const members = links.data?.members ?? [];
  if (members.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="vote-conflict"
      className="flex flex-col gap-2 rounded-xl bg-warning-soft p-4 text-sm"
    >
      <h3 id="vote-conflict" className="font-semibold text-fg-warning">
        {t("title")}
      </h3>
      {members.map((member) => (
        <p key={member.participant_name} className="text-fg">
          {t("match", {
            name: member.participant_name,
            relation: describe(member.relations),
          })}
        </p>
      ))}
      <p className="text-fg">{t("advice")}</p>
      {recused ? null : (
        <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onRecuse}>
          {t("recuse")}
        </Button>
      )}
    </section>
  );
}
