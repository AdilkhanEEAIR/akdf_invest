"use client";

import { useTranslations } from "next-intl";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "./button";
import { ConfirmDialog } from "./confirm-dialog";

interface ConfirmButtonProps {
  children: ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  tone?: "default" | "danger";
  pending?: boolean;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
  disabled?: boolean;
  details?: ReactNode;
  ariaLabel?: string;
  confirmDisabled?: boolean;
}

export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  onConfirm,
  tone = "default",
  pending = false,
  variant,
  size,
  className,
  disabled = false,
  details,
  ariaLabel,
  confirmDisabled = false,
}: ConfirmButtonProps) {
  const t = useTranslations("shared.confirm");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        disabled={disabled || pending}
        aria-label={ariaLabel}
        onClick={() => {
          setOpen(true);
        }}
      >
        {children}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        cancelLabel={t("cancel")}
        tone={tone}
        pending={pending}
        confirmDisabled={confirmDisabled}
        onConfirm={() => {
          setOpen(false);
          onConfirm();
        }}
      >
        {details}
      </ConfirmDialog>
    </>
  );
}
