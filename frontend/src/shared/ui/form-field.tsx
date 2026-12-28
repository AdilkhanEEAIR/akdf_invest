"use client";

import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { FieldProblem, isNativeField, useFieldCheck, type NativeField } from "./field-check";
import { Label } from "./label";

export interface FieldA11yProps {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
}

export function fieldA11yProps(
  id: string,
  error: string | undefined,
  hasHint = false,
): FieldA11yProps {
  const described = [hasHint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return described
    ? { id, "aria-invalid": Boolean(error), "aria-describedby": described }
    : { id, "aria-invalid": false };
}

interface FormFieldProps {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
  labelAction?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function FormField({
  id,
  label,
  error,
  hint,
  labelAction,
  className,
  children,
}: FormFieldProps) {
  const check = useFieldCheck();
  const shown = error ?? check.message;
  const on = (react: (field: NativeField) => void) => (event: { target: EventTarget }) => {
    if (isNativeField(event.target)) {
      react(event.target);
    }
  };

  return (
    <div
      className={cn("flex flex-col gap-2", className)}
      onChange={on(check.whileTyping)}
      onKeyUp={on(check.whileTyping)}
      onBlur={on(check.onLeave)}
      onInvalidCapture={on(check.onRefuse)}
    >
      {labelAction ? (
        <div className="flex items-baseline justify-between gap-3">
          <Label htmlFor={id}>{label}</Label>
          {labelAction}
        </div>
      ) : (
        <Label htmlFor={id}>{label}</Label>
      )}
      <FieldProblem value={check.message ? `${id}-error` : undefined}>{children}</FieldProblem>
      {hint ? (
        <p id={`${id}-hint`} className="-mt-0.5 text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
      {shown ? (
        <p
          id={`${id}-error`}
          role={error ? undefined : "alert"}
          className="flex items-start gap-1.5 text-sm text-fg-danger"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {shown}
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
