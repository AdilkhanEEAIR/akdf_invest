import { Meter, type MeterTone } from "@/shared/ui";
import { termShare } from "../lib/term";

interface TermLineProps {
  startedAt: string | null | undefined;
  dueAt: string | null | undefined;
  now: Date;
  overdue?: boolean;
  paused?: boolean;
  order?: number;
  className?: string;
}

export function TermLine({
  startedAt,
  dueAt,
  now,
  overdue = false,
  paused = false,
  order,
  className,
}: TermLineProps) {
  if (!startedAt || !dueAt) {
    return <Meter value={0} className={className ?? ""} />;
  }
  const late = overdue || new Date(dueAt) < now;
  let tone: MeterTone = "brand";
  if (paused) {
    tone = "warning";
  } else if (late) {
    tone = "bad";
  }
  return (
    <Meter
      value={late && !paused ? 1 : termShare(startedAt, dueAt, now)}
      tone={tone}
      order={order ?? 0}
      className={className ?? ""}
    />
  );
}
