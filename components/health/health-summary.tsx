import { formatNumber, formatShortDateKey, plural } from "@/lib/format";
import type { HealthSummary } from "@/lib/health";

const round = (value: number) => formatNumber(Math.round(value));
const tenth = (value: number) => formatNumber(Math.round(value * 10) / 10);

/** Averages over a stretch of days, as small figures; a dash where nothing was logged. */
export function HealthSummaryTiles({ summary }: { summary: HealthSummary }) {
  const tiles: { label: string; value: string | null; unit: string; note?: string }[] = [
    { label: "Съедено в день", value: summary.caloriesIn === null ? null : round(summary.caloriesIn), unit: "ккал" },
    { label: "Шагов в день", value: summary.steps === null ? null : round(summary.steps), unit: "" },
    { label: "Сон", value: summary.sleepHours === null ? null : tenth(summary.sleepHours), unit: "ч" },
    { label: "Энергия", value: summary.energy === null ? null : tenth(summary.energy), unit: "из 5" },
    {
      label: "Тренировки",
      value: String(summary.workouts),
      unit: plural(summary.workouts, ["раз", "раза", "раз"]),
      note: summary.workouts ? `${summary.workoutMinutes} мин` : undefined,
    },
    {
      label: "Вес",
      value: summary.weight ? tenth(summary.weight.value) : null,
      unit: "кг",
      note: summary.weight ? formatShortDateKey(summary.weight.date) : undefined,
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {tiles.map(({ label, value, unit, note }) => (
        <div key={label} className="rounded-lg bg-muted/60 px-3 py-2">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1">
            <span className="text-lg font-semibold tabular-nums">{value ?? "—"}</span>
            {value !== null && unit && <span className="text-xs text-muted-foreground">{unit}</span>}
            {value !== null && note && <span className="text-xs text-muted-foreground">· {note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
