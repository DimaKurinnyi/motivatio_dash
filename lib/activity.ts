import { addDays, parseDateKey, PLAN_WEEKS, toDateKey } from "@/lib/dates";

// Activity: on which days the user did something. An action is a task marked done or a habit
// logged (spec: the streak is counted from Task.doneAt and HabitLog, never stored).

export type DayActivity = { tasks: number; habits: number };
/** Date key (YYYY-MM-DD in the user's time zone) → what was done that day. */
export type ActivityByDay = Record<string, DayActivity>;

export function dayTotal(day: DayActivity | undefined): number {
  return day ? day.tasks + day.habits : 0;
}

/**
 * Activity of several plans as one. Versions of a plan (a copy kept before a goal was replaced, a
 * plan brought back from the archive) repeat the same marks, so each day takes the plan with the
 * most actions that day instead of adding them up.
 */
export function mergeVersions(plans: ActivityByDay[]): ActivityByDay {
  const merged: ActivityByDay = {};
  for (const plan of plans) {
    for (const [date, day] of Object.entries(plan)) {
      if (dayTotal(day) > dayTotal(merged[date])) merged[date] = day;
    }
  }
  return merged;
}

export type Streak = {
  /** Days in a row with at least one action, up to today; today counts once it has an action. */
  current: number;
  /** The longest such run. */
  best: number;
  /** Whether today already has an action. Until it does, the streak runs to yesterday. */
  todayDone: boolean;
};

export function streak(activity: ActivityByDay, today: string): Streak {
  const active = new Set(Object.keys(activity).filter((date) => date <= today && dayTotal(activity[date]) > 0));
  const todayDone = active.has(today);
  const todayDate = parseDateKey(today)!;

  let current = 0;
  for (
    let date = todayDone ? todayDate : addDays(todayDate, -1);
    active.has(toDateKey(date));
    date = addDays(date, -1)
  ) {
    current++;
  }

  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of [...active].sort()) {
    const date = parseDateKey(key)!;
    run = previous && toDateKey(addDays(previous, 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = date;
  }
  return { current, best, todayDone };
}

export type HeatCell = DayActivity & { date: string; count: number; future: boolean; today: boolean };

/** The plan's 26 weeks × 7 days, a week per column, starting on the plan's first day. */
export function planHeatmap(startDate: string, today: string, activity: ActivityByDay): HeatCell[][] {
  const start = parseDateKey(startDate)!;
  return Array.from({ length: PLAN_WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = toDateKey(addDays(start, week * 7 + day));
      const { tasks, habits } = activity[date] ?? { tasks: 0, habits: 0 };
      return { date, tasks, habits, count: tasks + habits, future: date > today, today: date === today };
    }),
  );
}

/** Color step 0..4 for a day's number of actions: none, 1, 2, 3, 4 or more. */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  return Math.min(Math.max(Math.floor(count), 0), 4) as 0 | 1 | 2 | 3 | 4;
}
