"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { useSeen } from "@/shared/lib";
import { Meter, Panel } from "@/shared/ui";

export interface FunnelStep {
  key: string;
  title: string;
  value: number;
  count: ReactNode;
}

interface FunnelColumnsProps {
  title: string;
  note: string;
  steps: readonly FunnelStep[];
}

type ColumnStyle = CSSProperties & { "--share": string; "--column": number };

function FunnelColumn({ share, order }: { share: number; order: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useSeen(ref);
  const style: ColumnStyle = {
    "--share": `${String(Math.round(share * 100))}%`,
    "--column": order,
  };
  return (
    <div ref={ref} style={style} className="funnel-column">
      <span className="funnel-column-fill" />
    </div>
  );
}

export function FunnelColumns({ title, note, steps }: FunnelColumnsProps) {
  const top = Math.max(...steps.map((step) => step.value), 1);

  return (
    <Panel id="overview-funnel" title={title} description={note}>
      <ol className="flex flex-col gap-5 @min-[48rem]:flex-row @min-[48rem]:gap-4">
        {steps.map((step, index) => (
          <li key={step.key} className="flex min-w-0 flex-1 flex-col gap-2 @min-[48rem]:gap-3">
            <div className="flex items-baseline justify-between gap-3 @min-[48rem]:order-2 @min-[48rem]:flex-col-reverse @min-[48rem]:gap-0.5">
              <span className="min-w-0 break-words text-fg-muted @min-[48rem]:text-sm">
                {step.title}
              </span>
              <span className="font-serif text-2xl leading-8 font-semibold text-fg">
                {step.count}
              </span>
            </div>
            <Meter value={step.value / top} order={index} className="@min-[48rem]:hidden" />
            <div aria-hidden="true" className="hidden @min-[48rem]:order-1 @min-[48rem]:block">
              <FunnelColumn share={step.value / top} order={index} />
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
