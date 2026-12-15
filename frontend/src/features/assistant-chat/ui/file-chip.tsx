import { FileText, X } from "lucide-react";
import { Button, Spinner } from "@/shared/ui";

interface FileChipProps {
  name: string;
  detail: string;
  busy: boolean;
  removeLabel: string;
  onRemove: () => void;
}

export function FileChip({ name, detail, busy, removeLabel, onRemove }: FileChipProps) {
  return (
    <div className="assistant-message flex items-center gap-2.5 rounded-xl bg-sunken px-3 py-2">
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface text-fg-brand"
      >
        {busy ? <Spinner className="size-4" /> : <FileText className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-fg">{name}</p>
        <p className="text-xs text-fg-muted">{detail}</p>
      </div>
      {busy ? null : (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

interface ContextLineProps {
  label: string;
  removeLabel: string;
  onRemove: () => void;
}

export function ContextLine({ label, removeLabel, onRemove }: ContextLineProps) {
  return (
    <div className="flex items-center gap-1.5 px-1 text-xs text-fg-muted">
      <FileText aria-hidden="true" className="size-3.5 shrink-0 text-fg-brand" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="grid size-5 place-items-center rounded hover:bg-sunken hover:text-fg focus-visible:outline-2 focus-visible:outline-line-brand"
      >
        <X aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}
