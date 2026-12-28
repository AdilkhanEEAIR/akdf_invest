import { useLocale, useTranslations } from "next-intl";
import { cn, dateTimeFormat } from "@/shared/lib";
import { MiniStepper, Stepper, type StepperState } from "@/shared/ui";
import type { CurrentStage } from "../model/schema";

function statesOf(stage: CurrentStage): StepperState[] {
  let current: StepperState = "current";
  if (stage.is_paused) {
    current = "paused";
  } else if (stage.is_overdue) {
    current = "late";
  }
  return Array.from({ length: stage.total }, (_, index) => {
    if (index + 1 === stage.position) {
      return current;
    }
    return index + 1 < stage.position ? "done" : "ahead";
  });
}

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
    <div className={cn("flex flex-col gap-3", className)}>
      <p
        className={cn(
          "text-sm font-medium text-fg",
          stage.is_overdue && "text-fg-danger",
          stage.is_paused && "text-fg-warning",
        )}
      >
        {text}
      </p>
      <MiniStepper states={statesOf(stage)} />
    </div>
  );
}

export function StagePath({ stage }: { stage: CurrentStage }) {
  const t = useTranslations("entities.application.stage");

  if (stage.steps.length === 0) {
    return <StageProgress stage={stage} />;
  }
  const states = statesOf(stage);
  return (
    <Stepper
      label={t("path")}
      items={stage.steps.map((name, index) => {
        const state = states[index] ?? "ahead";
        return {
          key: name,
          state,
          name,
          note: t(`notes.${state === "done" || state === "ahead" ? state : "current"}`),
        };
      })}
    />
  );
}
