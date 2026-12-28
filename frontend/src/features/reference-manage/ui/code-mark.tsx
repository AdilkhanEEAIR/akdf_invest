import type { ReactNode } from "react";

export function CodeMark({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md border border-line bg-page px-2 py-1 font-mono text-sm break-all text-fg-muted shadow-well">
      {children}
    </code>
  );
}
