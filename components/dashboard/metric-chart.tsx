"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { formatNumber } from "@/lib/format";

type Props = {
  startDate: string;
  today: string;
  unit: string;
  start: number;
  target: number;
  logs: { date: string; value: number }[];
  height?: number;
};

type Point = { t: number; value: number; label: string };

const dayFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" });
const toTime = (dateKey: string) => Date.parse(`${dateKey}T00:00:00Z`);
const DAY_MS = 24 * 60 * 60 * 1000;

/** One series in the goal color (`--goal`): the logged value over time, from the starting value toward a target line. */
export function MetricChart({ startDate, today, unit, start, target, logs, height = 160 }: Props) {
  const points: Point[] = [
    { t: toTime(startDate), value: start, label: "Старт" },
    ...logs.map((log) => ({ t: toTime(log.date), value: log.value, label: dayFormat.format(toTime(log.date)) })),
  ];
  const values = [start, target, ...logs.map((l) => l.value)];
  const pad = Math.max((Math.max(...values) - Math.min(...values)) * 0.15, 1);
  const lastIndex = points.length - 1;
  // At least a week wide, so the first days of the plan don't collapse the time axis.
  const xEnd = Math.max(toTime(today), points[lastIndex].t, points[0].t + 7 * DAY_MS);
  const ticks = dayTicks(points[0].t, xEnd);

  return (
    <div style={{ height }} className="w-full text-xs">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 16, right: 48, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeWidth={1} />
          <XAxis
            dataKey="t"
            type="number"
            domain={[points[0].t, xEnd]}
            ticks={ticks}
            tickFormatter={(t: number) => dayFormat.format(t)}
            tick={{ fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            domain={[Math.floor(Math.min(...values) - pad), Math.ceil(Math.max(...values) + pad)]}
            tick={{ fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(v: number) => formatNumber(v)}
          />
          <ReferenceLine
            y={target}
            stroke="var(--muted-foreground)"
            strokeWidth={1}
            label={{
              value: `цель ${formatNumber(target)} ${unit}`,
              position: "insideTopRight",
              fill: "var(--muted-foreground)",
              fontSize: 11,
            }}
          />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={(props) => <ChartTooltip {...props} unit={unit} />}
          />
          <Line
            dataKey="value"
            type="linear"
            stroke="var(--goal)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={{ r: 4, fill: "var(--goal)", stroke: "var(--card)", strokeWidth: 2 }}
            activeDot={{ r: 6, fill: "var(--goal)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
            label={({ x, y, index }) =>
              index === lastIndex && lastIndex > 0 ? (
                <text x={Number(x) + 8} y={Number(y) + 4} fill="var(--foreground)" fontSize={12} fontWeight={600}>
                  {formatNumber(points[lastIndex].value)}
                </text>
              ) : (
                <g />
              )
            }
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Up to 5 distinct ticks on whole days, evenly spaced from the start. */
function dayTicks(from: number, to: number): number[] {
  const days = Math.round((to - from) / DAY_MS);
  const step = Math.max(1, Math.ceil(days / 4));
  const ticks: number[] = [];
  for (let day = 0; day <= days; day += step) ticks.push(from + day * DAY_MS);
  return ticks;
}

function ChartTooltip({ active, payload, unit }: TooltipContentProps & { unit: string }) {
  const point = payload?.[0]?.payload as Point | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-sm">
      <div className="text-muted-foreground">{point.label}</div>
      <div className="font-medium">
        {formatNumber(point.value)} {unit}
      </div>
    </div>
  );
}
