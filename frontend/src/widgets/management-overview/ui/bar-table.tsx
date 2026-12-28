"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/shared/lib";
import { Meter, Panel } from "@/shared/ui";

export interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
  mark?: number | null;
  warning?: boolean;
  cells: ReactNode[];
}

interface BarTableProps {
  title: string;
  labelHeader: string;
  headers: string[];
  rows: BarRow[];
  note?: ReactNode;
}

export function BarTable({ title, labelHeader, headers, rows, note }: BarTableProps) {
  const id = useId();
  const top = Math.max(...rows.flatMap((row) => [row.value, row.mark ?? 0]), 1);

  return (
    <Panel
      id={id}
      title={title}
      description={note}
      className="h-full"
      bodyClassName="gap-0 p-0 @min-[40rem]:p-0"
    >
      <div className="relative overflow-x-auto rounded-b-xl pb-3">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead className="text-fg-muted">
            <tr>
              <th scope="col" className="pt-4 pr-3 pb-1 pl-5 font-medium @min-[40rem]:pl-6">
                {labelHeader}
              </th>
              {headers.map((header) => (
                <th
                  key={header}
                  scope="col"
                  className="pt-4 pr-3 pb-1 text-right font-medium whitespace-nowrap last:pr-5 @min-[40rem]:last:pr-6"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={row.key}
                className="transition-colors duration-(--duration-fast) hover:bg-page"
              >
                <th
                  scope="row"
                  className="w-full min-w-28 py-3 pr-3 pl-5 wrap-break-word font-medium text-fg @min-[40rem]:pl-6"
                >
                  {row.label}
                  <Meter
                    value={row.value / top}
                    tone={row.warning ? "bad" : "brand"}
                    mark={row.mark ? row.mark / top : null}
                    order={index}
                    className="mt-2"
                  />
                </th>
                {row.cells.map((cell, column) => (
                  <td
                    key={headers[column]}
                    className={cn(
                      "py-3 pr-3 text-right align-middle whitespace-nowrap text-fg last:pr-5 @min-[40rem]:last:pr-6",
                      column === 0 && "font-serif text-lg font-semibold",
                    )}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
