"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

interface PagerProps {
  page: number;
  pages: number;
  labels: { previous: string; next: string; current: string };
  onChange: (page: number) => void;
}

export function Pager({ page, pages, labels, onChange }: PagerProps) {
  if (pages <= 1) {
    return null;
  }
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={page <= 1}
        onClick={() => {
          onChange(page - 1);
        }}
      >
        <ChevronLeft aria-hidden="true" />
        {labels.previous}
      </Button>
      <span className="text-sm text-fg-muted tabular-nums">{labels.current}</span>
      <Button
        type="button"
        variant="outline"
        disabled={page >= pages}
        onClick={() => {
          onChange(page + 1);
        }}
      >
        {labels.next}
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
