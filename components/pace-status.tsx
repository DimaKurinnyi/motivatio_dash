import { CheckCircle2, Clock } from "lucide-react";
import { plural } from "@/lib/format";
import { isBehind } from "@/lib/progress";
import { cn } from "@/lib/utils";

type Props = {
  progress: number;
  expected: number;
  /** For task-based goals: how many tasks from earlier weeks are still open. */
  tasksBehind?: number;
  className?: string;
};

/** "в графике" / "отстаёшь на N задач": status color always comes with an icon and a label. */
export function PaceStatus({ progress, expected, tasksBehind, className }: Props) {
  const behind = isBehind(progress, expected);
  const label = !behind
    ? "в графике"
    : tasksBehind
      ? `отстаёшь на ${tasksBehind} ${plural(tasksBehind, ["задачу", "задачи", "задач"])}`
      : "отстаёшь от плана";
  const Icon = behind ? Clock : CheckCircle2;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap text-foreground",
        behind ? "bg-status-warning/20" : "bg-status-good/14",
        className,
      )}
    >
      <Icon className={cn("size-3.5", behind ? "text-status-warning" : "text-status-good")} aria-hidden />
      {label}
    </span>
  );
}
