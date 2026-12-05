import { Flame } from "lucide-react";
import type { Streak } from "@/lib/activity";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const days = (n: number) => `${n} ${plural(n, ["день", "дня", "дней"])}`;

/** Days in a row with at least one action; until today has one, a hint that the run is at stake. */
export function StreakBadge({ streak, className }: { streak: Streak; className?: string }) {
  const { current, best, todayDone } = streak;
  return (
    <div className={cn("flex flex-col items-end gap-0.5 text-right", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold",
          current > 0 ? "bg-primary/10 text-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        <Flame
          aria-hidden
          className={cn("size-4", todayDone ? "fill-primary text-primary" : "text-muted-foreground")}
        />
        {current > 0 ? `${days(current)} подряд` : "серии пока нет"}
      </span>
      <span className="text-xs text-muted-foreground">
        {current > 0 && !todayDone
          ? "отметь что-нибудь сегодня, чтобы не прервать"
          : best > current
            ? `рекорд — ${days(best)}`
            : current > 0
              ? "это твой рекорд"
              : "отметь задачу или привычку"}
      </span>
    </div>
  );
}
