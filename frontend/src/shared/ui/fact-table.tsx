import type { ReactNode } from "react";

export interface FactColumn {
  title: string;
  number?: boolean;
}

export interface FactRow {
  key: string;
  cells: ReactNode[];
}

interface FactTableProps {
  caption: string;
  columns: FactColumn[];
  rows: FactRow[];
}

export function FactTable({ caption, columns, rows }: FactTableProps) {
  return (
    <table className="block w-full text-left text-sm @min-[48rem]:table">
      <caption className="sr-only">{caption}</caption>
      <thead className="hidden text-xs text-fg-muted @min-[48rem]:table-header-group">
        <tr>
          {columns.map((column) => (
            <th
              key={column.title}
              scope="col"
              className={`bg-sunken px-4 py-2.5 font-semibold first:rounded-l-xl last:rounded-r-xl ${column.number ? "text-right" : ""}`}
            >
              {column.title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block @min-[48rem]:table-row-group">
        {rows.map((row) => (
          <tr
            key={row.key}
            className="block border-b border-line py-3 align-top last:border-b-0 @min-[48rem]:table-row @min-[48rem]:py-0"
          >
            {row.cells.map((cell, index) => {
              const column = columns[index];
              return index === 0 ? (
                <th
                  key={column?.title}
                  scope="row"
                  className="block pb-1 font-semibold text-fg @min-[48rem]:table-cell @min-[48rem]:px-4 @min-[48rem]:py-3"
                >
                  {cell}
                </th>
              ) : (
                <td
                  key={column?.title}
                  data-label={column?.title}
                  className={`flex items-baseline justify-between gap-4 py-0.5 text-fg before:text-fg-muted before:content-[attr(data-label)] @min-[48rem]:table-cell @min-[48rem]:px-4 @min-[48rem]:py-3 @min-[48rem]:before:hidden ${column?.number ? "tabular-nums @min-[48rem]:text-right" : ""}`}
                >
                  {cell}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
