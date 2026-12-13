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
          <XAxis
            type="number"
            tickFormatter={(value: number) => value.toFixed(2)}
            tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
            stroke="var(--border-default)"
          />
          <YAxis
            type="category"
            dataKey="label"
            width={190}
            tick={{ fontSize: 12, fill: "var(--text-primary)" }}
            stroke="var(--border-default)"
          />
          <ReferenceLine x={0} stroke="var(--text-secondary)" />
          <Bar
            dataKey="raises"
            stackId="effect"
            fill="var(--data-danger)"
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="lowers"
            stackId="effect"
            fill="var(--data-success)"
            radius={[4, 0, 0, 4]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
