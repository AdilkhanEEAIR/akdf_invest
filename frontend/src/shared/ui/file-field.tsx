"use client";

import { Upload } from "lucide-react";
import { fieldA11yProps, FormField } from "./form-field";

interface FileFieldProps {
  id: string;
  label: string;
  hint: string;
  chooseLabel: string;
  accept: string;
  files: readonly File[];
  onFiles: (files: File[]) => void;
  multiple?: boolean;
  error?: string | undefined;
}

export function FileField({
  id,
  label,
  hint,
  chooseLabel,
  accept,
  files,
  onFiles,
  multiple = false,
  error,
}: FileFieldProps) {
  return (
    <FormField id={id} label={label} hint={hint} error={error}>
      <div className="relative flex min-h-12 items-center gap-2 rounded-lg border-2 border-dashed border-line-field bg-page px-4 py-2.5 text-sm transition-colors duration-(--duration-fast) ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-line-brand hover:border-line-brand-soft">
        <Upload aria-hidden="true" className="size-5 shrink-0 text-fg-brand" />
        <span className="min-w-0 break-all text-fg">
          {files.length > 0 ? files.map((file) => file.name).join(", ") : chooseLabel}
        </span>
        <input
          {...fieldA11yProps(id, error, true)}
          type="file"
          accept={accept}
          multiple={multiple}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          onChange={(event) => {
            onFiles([...(event.target.files ?? [])]);
          }}
        />
      </div>
    </FormField>
  );
}
