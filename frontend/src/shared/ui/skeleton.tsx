import type * as React from "react";
import { cn } from "@/shared/lib";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("rounded-md bg-sunken", className)} {...props} />;
}

export { Skeleton };
