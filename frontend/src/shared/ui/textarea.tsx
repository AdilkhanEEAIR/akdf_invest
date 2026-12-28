"use client";

import type * as React from "react";
import { cn } from "@/shared/lib";
import { useFieldProblem } from "./field-check";
import { fieldBase } from "./field-styles";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  const problem = useFieldProblem(props);
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldBase, "flex field-sizing-content min-h-24 px-3.5 py-2.5", className)}
      {...props}
      {...problem}
    />
  );
}

export { Textarea };
