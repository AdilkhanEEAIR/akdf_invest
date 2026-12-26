import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { Document, ScanStatus } from "../model/schema";

const tones = {
  pending: "info",
  failed: "warning",
  infected: "bad",
} as const satisfies Partial<Record<ScanStatus, MarkTone>>;

export function isFileOpen({ scan_status: status }: Document): boolean {
  return status === undefined || status === "off" || status === "clean";
}

export function ScanMark({ document }: { document: Document }) {
  const t = useTranslations("entities.document.scan");
  const { scan_status: status } = document;
  if (status === undefined || status === "off" || status === "clean") {
    return null;
  }
  return (
    <span className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <Mark tone={tones[status]}>{t(`${status}.mark`)}</Mark>
      <span className="text-fg-muted">{t(`${status}.text`)}</span>
    </span>
  );
}
