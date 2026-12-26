import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { LinkItem, LinkMatch } from "../model/schema";

const tones: Record<LinkMatch, MarkTone> = {
  exact: "info",
  confirmed: "info",
  possible: "warning",
  rejected: "none",
};

export function MatchMark({ item }: { item: LinkItem }) {
  const t = useTranslations("entities.company-link.matches");
  return (
    <Mark tone={tones[item.match]}>
      {t(
        item.match === "possible" && item.participant.kind === "company"
          ? "possibleCompany"
          : item.match,
      )}
    </Mark>
  );
}
