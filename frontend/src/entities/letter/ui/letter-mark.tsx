import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { LetterStatus } from "../model/schema";

const tones: Record<LetterStatus, MarkTone> = {
  registered: "warning",
  in_work: "info",
  done: "good",
  filed: "none",
  draft: "none",
  on_approval: "info",
  approved: "warning",
  sent: "good",
  cancelled: "none",
};

export function LetterMark({
  status,
  inverse = false,
}: {
  status: LetterStatus;
  inverse?: boolean;
}) {
  const t = useTranslations("entities.letter.statuses");
  return (
    <Mark tone={tones[status]} inverse={inverse}>
      {t(status)}
    </Mark>
  );
}

export function LetterBoundary() {
  const t = useTranslations("entities.letter");
  return <p className="text-sm text-fg-muted">{t("boundary")}</p>;
}
