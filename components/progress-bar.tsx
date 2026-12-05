import { toPercent } from "@/lib/progress";
import { cn } from "@/lib/utils";

type Props = {
  /** 0..1 */
  value: number;
  /** Where the plan says it should be by now, 0..1: drawn as a tick across the bar. */
  expected?: number;
  label: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

const HEIGHT = { sm: "h-1.5", md: "h-2", lg: "h-3" };

/** Fill takes the surrounding goal color (`--goal`), or the primary color outside a goal. */
export function ProgressBar({ value, expected, label, size = "md", className }: Props) {
  const percent = toPercent(value);
  const expectedPercent = expected === undefined ? null : toPercent(expected);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={expectedPercent === null ? `${percent}%` : `${percent}%, по плану ${expectedPercent}%`}
      className={cn("relative w-full rounded-full bg-muted", HEIGHT[size], className)}
    >
      <div
        className={cn("h-full rounded-full bg-goal", percent > 0 && "min-w-1.5")}
        style={{ width: `${percent}%` }}
      />
      {expectedPercent !== null && expectedPercent > 0 && (
        <span
          aria-hidden
          className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground/80 ring-2 ring-card"
          style={{ left: `calc(${expectedPercent}% - 1px)` }}
        />
      )}
    </div>
  );
}

/** Legend for the tick drawn by ProgressBar. */
export function ExpectedTickLegend({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
      <span aria-hidden className="h-3 w-0.5 rounded-full bg-foreground/80" />
      где нужно быть по плану к этой неделе
    </p>
  );
}
