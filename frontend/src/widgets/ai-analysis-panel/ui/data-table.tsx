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
      <table className="block w-full text-left text-sm @min-[48rem]:table @min-[48rem]:min-w-[34rem]">
        <caption className="sr-only">{caption}</caption>
        <thead className="hidden bg-sunken text-xs text-fg-muted @min-[48rem]:table-header-group">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="p-3 font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block @min-[48rem]:table-row-group">{children}</tbody>
      </table>
    </div>
  );
}

export const rowStyle =
  "block border-t border-line py-2 align-top first:border-t-0 @min-[48rem]:table-row @min-[48rem]:py-0 @min-[48rem]:first:border-t";
export const cellStyle =
  "block px-3 py-1 before:block before:text-xs before:font-normal before:text-fg-muted before:content-[attr(data-label)] @min-[48rem]:table-cell @min-[48rem]:p-3 @min-[48rem]:before:hidden";
export const headStyle = "block px-3 py-1 font-medium @min-[48rem]:table-cell @min-[48rem]:p-3";
export const badgeStyle = "inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold";
