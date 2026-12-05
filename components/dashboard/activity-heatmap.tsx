"use client";

import { useRef, useState } from "react";
import { heatLevel, type HeatCell } from "@/lib/activity";
import { MONTH_WEEKS } from "@/lib/dates";
import { formatWeekdayDateKey, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const LEVEL_CLASS = ["bg-muted", "bg-heat-1", "bg-heat-2", "bg-heat-3", "bg-heat-4"] as const;
const weekdayShort = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" });

type Hover = { cell: HeatCell; x: number; y: number; align: "start" | "center" | "end" };

// Near an edge the tooltip grows inward instead of being cut off.
const EDGE = 90;
const ALIGN_CLASS = { start: "-translate-x-2", center: "-translate-x-1/2", end: "-translate-x-[calc(100%-0.5rem)]" };

/** 26 plan weeks as columns, the 7 days of each as rows; darker = more actions that day. */
export function ActivityHeatmap({ weeks }: { weeks: HeatCell[][] }) {
  const frame = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);

  function show(cell: HeatCell, target: HTMLElement) {
    const box = frame.current!.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const x = rect.left - box.left + rect.width / 2;
    const align = x < EDGE ? "start" : x > box.width - EDGE ? "end" : "center";
    setHover({ cell, x, y: rect.top - box.top, align });
  }

  return (
    <div className="flex flex-col gap-3">
      <div ref={frame} className="relative" onPointerLeave={() => setHover(null)}>
        <div
          aria-hidden
          className="grid gap-[2px]"
          style={{ gridTemplateColumns: "1.5rem repeat(26, minmax(0, 1fr))", gridTemplateRows: "auto repeat(7, auto)" }}
        >
          <span />
          {weeks.map((_, week) => {
            const month = MONTH_WEEKS.findIndex(([from]) => from === week + 1);
            return (
              <span key={week} className="h-4 text-[10px] leading-4 whitespace-nowrap text-muted-foreground">
                {month >= 0 ? `м${month + 1}` : ""}
              </span>
            );
          })}
          {Array.from({ length: 7 }, (_, day) => (
            <Row key={day} day={day} weeks={weeks} onHover={show} />
          ))}
        </div>
        {hover && (
          <div
            className={cn(
              "pointer-events-none absolute z-10 w-max max-w-56 -translate-y-full rounded-md bg-foreground px-2 py-1 text-xs text-background shadow-md",
              ALIGN_CLASS[hover.align],
            )}
            style={{ left: hover.x, top: hover.y - 6 }}
          >
            <span className="font-medium">{formatWeekdayDateKey(hover.cell.date)}</span>
            <br />
            {describe(hover.cell)}
          </div>
        )}
      </div>
      <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
        меньше
        {LEVEL_CLASS.map((cls) => (
          <span key={cls} className={cn("size-3 rounded-[3px]", cls)} />
        ))}
        больше
      </div>
      <table className="sr-only">
        <caption>Активность по неделям плана</caption>
        <thead>
          <tr>
            <th>Неделя</th>
            <th>Дней с действиями</th>
            <th>Действий</th>
          </tr>
        </thead>
        <tbody>
          {weeks
            .filter((week) => !week[0].future)
            .map((week, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{week.filter((c) => c.count > 0).length}</td>
                <td>{week.reduce((sum, c) => sum + c.count, 0)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({
  day,
  weeks,
  onHover,
}: {
  day: number;
  weeks: HeatCell[][];
  onHover: (cell: HeatCell, target: HTMLElement) => void;
}) {
  return (
    <>
      <span className="pr-1 text-[10px] leading-none text-muted-foreground self-center">
        {day % 2 === 0 ? weekdayShort.format(Date.parse(`${weeks[0][day].date}T00:00:00Z`)) : ""}
      </span>
      {weeks.map((week) => {
        const cell = week[day];
        return (
          <span
            key={cell.date}
            onPointerEnter={(e) => !cell.future && onHover(cell, e.currentTarget)}
            className={cn(
              "aspect-square rounded-[3px]",
              cell.future ? "bg-muted/40" : LEVEL_CLASS[heatLevel(cell.count)],
              cell.today && "ring-2 ring-foreground/70 ring-offset-1 ring-offset-card",
            )}
          />
        );
      })}
    </>
  );
}

function describe(cell: HeatCell): string {
  if (cell.count === 0) return "ничего не отмечено";
  const parts = [];
  if (cell.tasks) parts.push(`${cell.tasks} ${plural(cell.tasks, ["задача", "задачи", "задач"])}`);
  if (cell.habits) parts.push(`${cell.habits} ${plural(cell.habits, ["привычка", "привычки", "привычек"])}`);
  return parts.join(", ");
}
