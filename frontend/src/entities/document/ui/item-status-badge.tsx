"use client";

import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { ItemStatus } from "../model/schema";

const tones: Record<ItemStatus, MarkTone> = {
  requested: "none",
  received: "info",
  accepted: "good",
  returned: "warning",
};

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const t = useTranslations("entities.document.itemStatus");
  return (
    <Mark tone={tones[status]} status={status} className="whitespace-nowrap">
      {t(status)}
    </Mark>
  );
}
