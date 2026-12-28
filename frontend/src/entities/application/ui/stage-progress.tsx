import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
import { Meter } from "@/shared/ui";
import type { CurrentStage } from "../model/schema";

export function StageProgress({ stage, className }: { stage: CurrentStage; className?: string }) {
  const t = useTranslations("entities.application.stage");
  const locale = useLocale();
  const date = dateTimeFormat(locale, { day: "numeric", month: "short" });
  const position = { position: stage.position, total: stage.total, name: stage.name };
  let text = t("position", position);
  if (stage.is_paused) {
    text = t("positionPaused", position);
  } else if (stage.due_at) {
    text = t(stage.is_overdue ? "positionOverdue" : "positionDue", {
      ...position,
      date: date.format(new Date(stage.due_at)),
    });
  }

  return (
    <div className={cn("flex max-w-md flex-col gap-2", className)}>
      <p
        className={cn(
          "text-sm font-medium text-fg",
          stage.is_overdue && "text-fg-danger",
          stage.is_paused && "text-fg-warning",
        )}
      >
        {text}
      </p>
      <div aria-hidden="true" className="flex gap-1">
        {Array.from({ length: stage.total }, (_, index) => (
          <span
            key={index}
            data-segment={index < stage.position ? "reached" : "ahead"}
            className="flex-1"
          >
            <Meter value={index < stage.position ? 1 : 0} order={index} />
          </span>
        ))}
      </div>
    </div>
  );
}
