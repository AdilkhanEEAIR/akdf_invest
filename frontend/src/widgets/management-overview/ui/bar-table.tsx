import type { ReactNode } from "react";
import { cn } from "@/shared/lib";
import { Meter } from "@/shared/ui";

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
  className?: string;
}

export function BarTable({ title, labelHeader, headers, rows, note, className }: BarTableProps) {
  const top = Math.max(...rows.flatMap((row) => [row.value, row.mark ?? 0]), 1);

  return (
    <section
      aria-label={title}
      className={cn("flex min-w-0 flex-col gap-3 border-t border-line pt-5", className)}
    >
      <h2 className="text-lg font-semibold text-fg">{title}</h2>
      {note ? <p className="text-sm text-fg-muted">{note}</p> : null}
      <div className="relative overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead className="text-xs text-fg-muted">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">
                {labelHeader}
              </th>
              {headers.map((header) => (
                <th
                  key={header}
                  scope="col"
                  className="py-2 pl-2 text-right font-medium whitespace-nowrap @min-[40rem]:pl-4"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.key} className="border-t border-line align-top">
                <th
                  scope="row"
                  className="w-full min-w-24 py-3 pr-2 wrap-break-word font-normal text-fg"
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
                    className="py-3 pl-2 text-right whitespace-nowrap text-fg @min-[40rem]:pl-4"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
