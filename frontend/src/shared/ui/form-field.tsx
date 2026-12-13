import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { Label } from "./label";

export interface FieldA11yProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

export function fieldA11yProps(id: string, error: string | undefined): FieldA11yProps {
  return error
    ? { id, "aria-invalid": true, "aria-describedby": `${id}-error` }
    : { id, "aria-invalid": false };
}

interface FormFieldProps {
  id: string;
  label: string;
  error?: string | undefined;
  className?: string;
  children: ReactNode;
}

export function FormField({ id, label, error, className, children }: FormFieldProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-fg-danger">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FormError({ message }: { message: string | undefined }) {
  if (!message) {
    return null;
  }
  return (
    <p
      role="alert"
      className="rounded-lg border border-fg-danger/30 bg-danger-soft p-3 text-sm text-fg-danger"
    >
      {message}
    </p>
  );
}
