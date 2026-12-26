import { useTranslations } from "next-intl";
import type { RelationRead } from "../model/schema";

export function useRelationText(): (relations: RelationRead[]) => string {
  const t = useTranslations("entities.company-link.relations");
  return (relations) =>
    relations
      .map(({ relation, detail }) => (detail ? `${t(relation)} (${detail})` : t(relation)))
      .join(", ");
}
