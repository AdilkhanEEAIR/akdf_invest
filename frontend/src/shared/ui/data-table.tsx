"use client";

import type { ReactNode } from "react";
import { useRouter } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import { surfaceClass } from "./surface";

export interface TableColumn {
  key: string;
  label: string;
  end?: boolean;
  className?: string;
}

export interface TableRow {
  key: string;
  href?: string | undefined;
  flagged?: boolean;
  cells: readonly ReactNode[];
}

interface DataTableProps {
  caption: string;
  columns: readonly TableColumn[];
  rows: readonly TableRow[];
  className?: string;
}

const cellClass =
  "flex items-start justify-between gap-4 px-4 py-1.5 @min-[56rem]:table-cell @min-[56rem]:px-4 @min-[56rem]:py-4 @min-[56rem]:align-middle @min-[56rem]:first:pl-6 @min-[56rem]:last:pr-6";

export function DataTable({ caption, columns, rows, className }: DataTableProps) {
  const router = useRouter();

  return (
    <div className={cn(surfaceClass, "overflow-hidden", className)}>
      <table className="block w-full border-collapse text-left text-sm @min-[56rem]:table">
        <caption className="sr-only">{caption}</caption>
        <thead className="hidden bg-page text-fg-muted @min-[56rem]:table-header-group">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  "border-b border-line px-4 py-3.5 font-semibold first:pl-6 last:pr-6",
                  column.end && "text-right",
                  column.className,
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block @min-[56rem]:table-row-group">
          {rows.map((row) => (
            <tr
              key={row.key}
              data-signals={row.flagged === true ? true : undefined}
              className={cn(
                "block border-t border-line py-3 transition-colors duration-(--duration-fast) first:border-t-0 @min-[56rem]:table-row @min-[56rem]:py-0",
                row.href && "cursor-pointer hover:bg-page",
              )}
              onClick={(event) => {
                if (
                  row.href &&
                  event.target instanceof Element &&
                  !event.target.closest("a, button")
                ) {
                  router.push(row.href);
                }
              }}
            >
              {columns.map((column, index) =>
                index === 0 ? (
                  <th key={column.key} scope="row" className={cn(cellClass, "font-normal")}>
                    {row.cells[index]}
                  </th>
                ) : (
                  <td
                    key={column.key}
                    className={cn(cellClass, column.end && "@min-[56rem]:text-right")}
                  >
                    <span className="shrink-0 text-fg-muted @min-[56rem]:hidden">
                      {column.label}
                    </span>
                    <div
                      className={cn(
                        "min-w-0 text-right @min-[56rem]:text-left",
                        column.end && "@min-[56rem]:text-right",
                      )}
                    >
                      {row.cells[index]}
                    </div>
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
