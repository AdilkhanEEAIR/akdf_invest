import { useTranslations } from "next-intl";
import { Mark, type MarkTone } from "@/shared/ui";
import type { AssignmentStatus } from "../model/schema";

const tones: Record<AssignmentStatus, MarkTone> = {
  open: "info",
  done: "warning",
  returned: "bad",
  accepted: "good",
  cancelled: "none",
};

export function AssignmentMark({ status }: { status: AssignmentStatus }) {
  const t = useTranslations("entities.assignment.statuses");
  return <Mark tone={tones[status]}>{t(status)}</Mark>;
}
