import type { GoalType } from "@/generated/prisma/enums";
import { PLAN_WEEKS } from "@/lib/dates";

export type ProgressInput = {
  type: GoalType;
  tasksDone: number;
  tasksTotal: number;
  metricStart: number | null;
  metricTarget: number | null;
  /** Latest logged metric value, if any. */
  metricLast: number | null;
};

/** Goal progress, 0..1: done tasks / all tasks; a metric goal uses its latest value. */
export function goalProgress(goal: ProgressInput): number {
  if (goal.type === "METRIC" && goal.metricStart !== null && goal.metricTarget !== null) {
    return metricProgress(goal.metricStart, goal.metricTarget, goal.metricLast);
  }
  return goal.tasksTotal === 0 ? 0 : goal.tasksDone / goal.tasksTotal;
}

export function metricProgress(start: number, target: number, last: number | null): number {
  if (last === null) return 0;
  if (target === start) return last === target ? 1 : 0;
  return clamp01((last - start) / (target - start));
}

/**
 * Where a goal should be by the start of the current week, 0..1: the share of tasks planned for
 * earlier weeks; a metric goal is expected to move evenly from its first week (week 1, or later for
 * a goal that replaced another mid-plan) to the end of week 26.
 */
export function expectedProgress(
  goal: ProgressInput & { tasksDue: number; startWeek?: number },
  position: { week: number; finished: boolean },
): number {
  if (position.finished) return 1;
  if (goal.type === "METRIC" && goal.metricStart !== null && goal.metricTarget !== null) {
    const startWeek = goal.startWeek ?? 1;
    return Math.max(position.week - startWeek, 0) / (PLAN_WEEKS - startWeek + 1);
  }
  return goal.tasksTotal === 0 ? 0 : goal.tasksDue / goal.tasksTotal;
}

/** Behind schedule when progress is more than one percentage point short of the plan. */
export function isBehind(progress: number, expected: number): boolean {
  return expected - progress > 0.01;
}

export function overallProgress(progresses: number[]): number {
  if (progresses.length === 0) return 0;
  return progresses.reduce((sum, p) => sum + p, 0) / progresses.length;
}

export function toPercent(progress: number): number {
  return Math.round(clamp01(progress) * 100);
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}
