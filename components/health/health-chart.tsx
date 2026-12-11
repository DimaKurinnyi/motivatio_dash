"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatNumber } from "@/lib/format";

type Props = {
  /** One point per calendar day, oldest first; null where the day has no value. */
  data: { date: string; value: number | null }[];
  unit: string;
  /** Columns for amounts per day (calories, steps, sleep); a line for a level (weight). */
  kind: "bar" | "line";
  height?: number;
};

type Point = { date: string; value: number | null };

const dayFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" });
const formatDay = (date: string) => dayFormat.format(Date.parse(`${date}T00:00:00Z`));

/** One measure over the last days, in the primary color: a single series, so no legend. */
export function HealthChart({ data, unit, kind, height = 140 }: Props) {
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  if (values.length === 0) {
    return (
      <div style={{ height }} className="flex items-center justify-center text-sm text-muted-foreground">
        Пока нет записей
      </div>
    );
  }

  const xAxis = (
    <XAxis
      dataKey="date"
      tickFormatter={formatDay}
      tick={{ fill: "var(--muted-foreground)" }}
      tickLine={false}
      axisLine={{ stroke: "var(--border)" }}
      interval="preserveStartEnd"
      minTickGap={32}
    />
  );
  const tooltip = (
    <Tooltip
      cursor={kind === "bar" ? { fill: "var(--muted)" } : { stroke: "var(--muted-foreground)", strokeWidth: 1 }}
      content={(props) => <ChartTooltip {...props} unit={unit} />}
    />
  );
  const grid = <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />;
  const margin = { top: 8, right: 8, bottom: 0, left: 0 };

  return (
    <div style={{ height }} className="w-full text-xs">
      <ResponsiveContainer width="100%" height="100%">
        {kind === "bar" ? (
          <BarChart data={data} margin={margin} barCategoryGap={2}>
            {grid}
            {xAxis}
            <YAxis
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(v: number) => formatNumber(v)}
            />
            {tooltip}
            <Bar dataKey="value" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        ) : (
          <LineChart data={data} margin={margin}>
            {grid}
            {xAxis}
            <YAxis
              domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]}
              allowDecimals={false}
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(v: number) => formatNumber(v)}
            />
            {tooltip}
            <Line
              dataKey="value"
              type="linear"
              connectNulls
              stroke="var(--primary)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

function ChartTooltip({ active, payload, unit }: TooltipContentProps & { unit: string }) {
  const point = payload?.[0]?.payload as Point | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
      <div className="text-muted-foreground">{formatDay(point.date)}</div>
      <div className="font-medium">{point.value === null ? "нет записи" : `${formatNumber(point.value)} ${unit}`}</div>
    </div>
  );
}
