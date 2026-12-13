import { cn } from "@/shared/lib";

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-slot="spinner"
      className={cn(
        "inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent [animation-duration:900ms] [animation-timing-function:linear]",
        className,
      )}
    />
  );
}

export function ProgressIndicator({ label, className }: { label: string; className?: string }) {
  return (
    <span
      role="status"
      className={cn("inline-flex items-center gap-2 text-sm text-fg-muted", className)}
    >
      <Spinner className="text-fg-brand" />
      {label}
    </span>
  );
}
