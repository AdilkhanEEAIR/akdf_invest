"use client";

import { Check, Pause, X } from "lucide-react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { cn, useSeen } from "@/shared/lib";
import { Meter, type MeterTone } from "./meter";

export type StepperState = "done" | "current" | "late" | "paused" | "closed" | "ahead";

export interface StepperItem {
  key: string;
  state: StepperState;
  name: ReactNode;
  note?: ReactNode;
  mark?: string | undefined;
  share?: number | undefined;
}

type StepStyle = CSSProperties & { "--step": number };

const STEP_MS = 260;
const LINE_MS = 520;

const discs: Record<StepperState, string> = {
  done: "bg-data-success text-surface",
  current: "bg-brand text-fg-on-brand ring-4 ring-brand-soft",
  late: "bg-danger-strong text-fg-on-brand ring-4 ring-danger-soft",
  paused: "bg-highlight text-fg-on-highlight ring-4 ring-warning-soft",
  closed: "bg-line-field text-surface",
  ahead: "border-2 border-line-field bg-surface text-fg-muted",
};

const names: Record<StepperState, string> = {
  done: "text-fg",
  current: "font-semibold text-fg",
  late: "font-semibold text-fg-danger",
  paused: "font-semibold text-fg-warning",
  closed: "text-fg",
  ahead: "text-fg-muted",
};

const lines: Record<StepperState, { value: number; tone: MeterTone }> = {
  done: { value: 1, tone: "good" },
  current: { value: 0, tone: "brand" },
  late: { value: 1, tone: "bad" },
  paused: { value: 0.5, tone: "warning" },
  closed: { value: 1, tone: "muted" },
  ahead: { value: 0, tone: "muted" },
};

function isActive(state: StepperState): boolean {
  return state === "current" || state === "late" || state === "paused";
}

function stepStyle(index: number): StepStyle {
  return { "--step": index };
}

function Sign({ state, mark }: { state: StepperState; mark: string }) {
  if (state === "done") {
    return <Check strokeWidth={3} />;
  }
  if (state === "paused") {
    return <Pause strokeWidth={3} />;
  }
  if (state === "closed") {
    return <X strokeWidth={3} />;
  }
  return state === "late" ? "!" : mark;
}

interface StepperProps {
  label?: string | undefined;
  items: readonly StepperItem[];
  vertical?: boolean;
  className?: string;
}

export function Stepper({ label, items, vertical = false, className }: StepperProps) {
  const ref = useRef<HTMLOListElement>(null);
  useSeen(ref);

  return (
    <ol
      ref={ref}
      aria-label={label}
      data-slot="stepper"
      className={cn("stepper flex flex-col", !vertical && "@min-[48rem]:flex-row", className)}
    >
      {items.map((item, index) => {
        const last = index === items.length - 1;
        const line = {
          value: item.share ?? lines[item.state].value,
          tone: lines[item.state].tone,
          delayMs: index * STEP_MS + 120,
          timeMs: LINE_MS,
        };
        return (
          <li
            key={item.key}
            data-state={item.state}
            style={stepStyle(index)}
            className={cn(
              "relative flex min-w-0 gap-4 pb-6 last:pb-0",
              !vertical && "@min-[48rem]:flex-col @min-[48rem]:gap-3 @min-[48rem]:pb-0",
              !vertical &&
                (last
                  ? "@min-[48rem]:max-w-[14rem] @min-[48rem]:flex-none"
                  : "@min-[48rem]:flex-1"),
            )}
          >
            <div
              className={cn(
                "flex shrink-0 flex-col items-center gap-2",
                !vertical && "@min-[48rem]:flex-row @min-[48rem]:pr-2",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "step-disc flex size-11 shrink-0 items-center justify-center rounded-full font-serif text-lg font-semibold shadow-disc [&_svg]:size-5",
                  discs[item.state],
                )}
              >
                <Sign state={item.state} mark={item.mark ?? String(index + 1)} />
              </span>
              {last ? null : (
                <>
                  <Meter
                    {...line}
                    vertical
                    className={cn("-mb-4 min-h-6 flex-1", !vertical && "@min-[48rem]:hidden")}
                  />
                  {vertical ? null : (
                    <Meter {...line} className="hidden flex-1 @min-[48rem]:block" />
                  )}
                </>
              )}
            </div>
            <div
              className={cn(
                "flex min-w-0 flex-col gap-0.5 pt-1.5",
                !vertical && "@min-[48rem]:pt-0 @min-[48rem]:pr-4",
              )}
            >
              <span
                aria-current={isActive(item.state) ? "step" : undefined}
                className={cn("leading-6 break-words", names[item.state])}
              >
                {item.name}
              </span>
              {item.note ? <span className="text-sm text-fg-muted">{item.note}</span> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function MiniStepper({
  states,
  className,
}: {
  states: readonly StepperState[];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useSeen(ref);

  return (
    <div ref={ref} aria-hidden="true" className={cn("stepper flex items-center", className)}>
      {states.map((state, index) => (
        <span
          key={index}
          data-step={state}
          style={stepStyle(index)}
          className={cn(
            "flex items-center gap-1 pr-1",
            index < states.length - 1 ? "min-w-0 flex-1" : "shrink-0",
          )}
        >
          <span
            className={cn(
              "step-disc flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold shadow-disc [&_svg]:size-3.5",
              discs[state],
            )}
          >
            <Sign state={state} mark={String(index + 1)} />
          </span>
          {index < states.length - 1 ? (
            <Meter
              {...lines[state]}
              delayMs={index * STEP_MS + 120}
              timeMs={LINE_MS}
              className="flex-1"
            />
          ) : null}
        </span>
      ))}
    </div>
  );
}
