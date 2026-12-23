"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/shared/lib";
import type { ItemStatus } from "../model/schema";

const tones: Record<ItemStatus, string> = {
  requested: "bg-sunken text-fg-muted",
  received: "bg-info-soft text-fg-info",
  accepted: "bg-success-soft text-fg-success",
  returned: "bg-warning-soft text-fg-warning",
};

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const t = useTranslations("entities.document.itemStatus");
  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tones[status],
      )}
    >
      {t(status)}
    </span>
  );
}
