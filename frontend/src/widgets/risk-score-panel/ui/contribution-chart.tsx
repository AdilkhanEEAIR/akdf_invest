"use client";

import { useLocale } from "next-intl";
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { numberFormat } from "@/shared/lib";

interface ChartRow {
  label: string;
  contribution: number;
}

const ROW_HEIGHT = 40;
const AXIS_HEIGHT = 48;

export function ContributionChart({ rows }: { rows: ChartRow[] }) {
  const ticks = numberFormat(useLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const data = rows.map((row) => ({
    label: row.label,
    raises: Math.max(row.contribution, 0),
    lowers: Math.min(row.contribution, 0),
  }));
  return (
    <div
      aria-hidden="true"
      className="w-full"
      style={{ height: rows.length * ROW_HEIGHT + AXIS_HEIGHT }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          accessibilityLayer={false}
          data={data}
          layout="vertical"
          stackOffset="sign"
          margin={{ left: 16, right: 16 }}
        >
          <XAxis
            type="number"
            tickFormatter={(value: number) => ticks.format(value)}
            tick={{ fontSize: 12, fill: "var(--text-secondary)" }}
            stroke="var(--border-default)"
          />
          <YAxis
            type="category"
            dataKey="label"
            width={190}
            interval={0}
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
