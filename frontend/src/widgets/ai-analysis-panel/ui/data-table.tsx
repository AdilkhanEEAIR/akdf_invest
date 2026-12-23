import type { ReactNode } from "react";

interface DataTableProps {
  caption: string;
  columns: string[];
  children: ReactNode;
}

export function DataTable({ caption, columns, children }: DataTableProps) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="relative overflow-x-auto rounded-xl border border-line"
    >
      <table className="w-full min-w-[34rem] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-sunken text-xs text-fg-muted">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="p-3 font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const rowStyle = "border-t border-line align-top";
export const badgeStyle = "inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold";
