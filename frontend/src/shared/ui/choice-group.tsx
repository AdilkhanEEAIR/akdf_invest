"use client";

import { TriangleAlert } from "lucide-react";
import { useId } from "react";
import { cn } from "@/shared/lib";

interface ChoiceGroupProps<T extends string> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onValue: (value: T) => void;
  error?: string | undefined;
  className?: string;
}

export function ChoiceGroup<T extends string>({
  legend,
  options,
  value,
  onValue,
  error,
  className,
}: ChoiceGroupProps<T>) {
  const name = useId();
  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={error ? `${name}-error` : undefined}
    >
      <legend className="mb-1 text-sm font-medium text-fg">{legend}</legend>
      <div className={cn("grid gap-2", className)}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border-2 px-3 py-2 text-center text-sm font-semibold transition-[translate,box-shadow,background-color,border-color,color] duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-line-brand",
              value === option.value
                ? "border-brand bg-brand text-fg-on-brand shadow-well"
                : "border-line-field bg-surface text-fg shadow-tile hover:border-line-brand active:translate-y-0.5 active:shadow-none",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              className="sr-only"
              onChange={() => {
                onValue(option.value);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-error`} className="flex items-start gap-1.5 text-sm text-fg-danger">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
