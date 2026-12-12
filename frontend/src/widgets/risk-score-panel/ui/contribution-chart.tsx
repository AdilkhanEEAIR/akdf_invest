"use client";

import { Bar, BarChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";

interface ChartRow {
  label: string;
  contribution: number;
}

export function ContributionChart({ rows }: { rows: ChartRow[] }) {
  const data = rows.map((row) => ({
    label: row.label,
    raises: Math.max(row.contribution, 0),
    lowers: Math.min(row.contribution, 0),
  }));
  return (
    <div aria-hidden="true" className="h-80 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" stackOffset="sign" margin={{ left: 16, right: 16 }}>
          <XAxis type="number" tickFormatter={(value: number) => value.toFixed(2)} />
          <YAxis type="category" dataKey="label" width={190} tick={{ fontSize: 12 }} />
          <ReferenceLine x={0} stroke="currentColor" />
          <Bar dataKey="raises" stackId="effect" fill="#dc2626" isAnimationActive={false} />
          <Bar dataKey="lowers" stackId="effect" fill="#059669" isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
