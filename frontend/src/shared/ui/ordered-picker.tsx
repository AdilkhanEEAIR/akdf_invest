"use client";

import { ArrowUp, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { SelectField } from "./fields";

interface OrderedPickerProps {
  id: string;
  label: string;
  hint: string;
  placeholder: string;
  orderLabel: string;
  upLabel: (name: string) => string;
  removeLabel: (name: string) => string;
  options: readonly { value: string; label: string }[];
  value: readonly string[];
  onValue: (value: string[]) => void;
  max: number;
  error?: string | undefined;
}

export function OrderedPicker({
  id,
  label,
  hint,
  placeholder,
  orderLabel,
  upLabel,
  removeLabel,
  options,
  value,
  onValue,
  max,
  error,
}: OrderedPickerProps): ReactNode {
  return (
    <>
      <SelectField
        id={id}
        label={label}
        hint={hint}
        value=""
        placeholder={placeholder}
        disabled={value.length >= max}
        onValue={(added) => {
          if (added) {
            onValue([...value, added]);
          }
        }}
        options={options.filter((option) => !value.includes(option.value))}
        error={error}
      />
      {value.length > 0 ? (
        <ol aria-label={orderLabel} className="flex flex-col border-t border-line">
          {value.map((item, index) => {
            const name = options.find((option) => option.value === item)?.label ?? item;
            return (
              <li
                key={item}
                className="flex items-center justify-between gap-2 border-b border-line py-2"
              >
                <span className="min-w-0 break-words text-fg">
                  {`${String(index + 1)}. ${name}`}
                </span>
                <span className="flex shrink-0">
                  {index > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={upLabel(name)}
                      onClick={() => {
                        const next = value.filter((other) => other !== item);
                        next.splice(index - 1, 0, item);
                        onValue(next);
                      }}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={removeLabel(name)}
                    onClick={() => {
                      onValue(value.filter((other) => other !== item));
                    }}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </>
  );
}
