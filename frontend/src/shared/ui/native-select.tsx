import type * as React from "react";
import { cn } from "@/shared/lib";
import { fieldBase } from "./field-styles";

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(fieldBase, "h-11 cursor-pointer px-3 py-2", className)}
      {...props}
    />
  );
}

export { NativeSelect };
