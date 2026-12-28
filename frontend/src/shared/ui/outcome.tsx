import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { LinkArt } from "./illustration";
import { riseStyle } from "./rise";
import { tileClass } from "./surface";

interface OutcomeProps {
  title: string;
  text: string;
  joined?: boolean;
  level?: 1 | 2;
  reasons?: readonly string[];
  reasonsTitle?: string;
  children?: ReactNode;
}

export function Outcome({
  title,
  text,
  joined = false,
  level = 1,
  reasons = [],
  reasonsTitle,
  children,
}: OutcomeProps) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div data-slot="outcome" className="flex flex-col gap-7">
      <LinkArt joined={joined} className="-ml-3 w-44" />
      <div role="status" className="flex flex-col gap-3">
        <Heading className="font-serif text-3xl font-semibold tracking-tight text-balance text-fg @min-[40rem]:text-4xl">
          {title}
        </Heading>
        <p className="text-fg-muted">{text}</p>
      </div>
      {reasons.length > 0 ? (
        <div className="flex flex-col gap-3">
          {reasonsTitle ? <p className="font-semibold text-fg">{reasonsTitle}</p> : null}
          <ul className="flex flex-col gap-2.5">
            {reasons.map((reason, index) => (
              <li
                key={reason}
                style={riseStyle(index)}
                className={cn(tileClass, "rise py-3 text-fg")}
              >
                {reason}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {children ? (
        <div className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:flex-wrap">
          {children}
        </div>
      ) : null}
    </div>
  );
}
