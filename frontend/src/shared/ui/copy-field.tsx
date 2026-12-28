"use client";

import { useRef, useState } from "react";
import { cn } from "@/shared/lib";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";

interface CopyFieldProps {
  id: string;
  label: string;
  value: string;
  copyLabel: string;
  copiedLabel: string;
  className?: string;
}

export function CopyField({ id, label, value, copyLabel, copiedLabel, className }: CopyFieldProps) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      field.current?.select();
    }
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
        <Input
          ref={field}
          id={id}
          readOnly
          value={value}
          className="min-w-0 font-mono text-sm @min-[40rem]:flex-1"
          onFocus={(event) => {
            event.target.select();
          }}
        />
        <Button
          type="button"
          onClick={() => {
            void copy();
          }}
        >
          {copied ? copiedLabel : copyLabel}
        </Button>
      </div>
    </div>
  );
}
