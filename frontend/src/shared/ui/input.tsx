"use client";

import type * as React from "react";
import { cn } from "@/shared/lib";
import { useFieldProblem } from "./field-check";
import { fieldBase } from "./field-styles";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const problem = useFieldProblem(props);
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldBase,
        "h-11 px-3.5 py-2 selection:bg-brand-soft file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-fg",
        className,
      )}
      {...props}
      {...problem}
    />
  );
}

export { Input };
