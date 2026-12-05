import "server-only";
import { mergeVersions, type ActivityByDay } from "@/lib/activity";
import { addDays, todayInTimeZone, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";

/**
 * What the user did each day since `since`, across all their plans (archived versions included,
 * so replacing a goal or starting over doesn't wipe the history). Done tasks count on the day
 * they were marked, in the user's time zone; habit logs on their own date.
 */
export async function getActivity(userId: string, since: Date, timeZone: string): Promise<ActivityByDay> {
  const plans = { userId, status: { not: "DRAFT" as const } };
  const [tasks, habits] = await Promise.all([
    db.task.findMany({
      // A day of slack: `since` is a calendar date and doneAt a moment in time.
      where: { doneAt: { gte: addDays(since, -1) }, milestone: { goal: { plan: plans } } },
      select: { doneAt: true, milestone: { select: { goal: { select: { planId: true } } } } },
    }),
    db.habitLog.findMany({
      where: { date: { gte: since }, goal: { plan: plans } },
      select: { date: true, goal: { select: { planId: true } } },
    }),
  ]);

  const byPlan = new Map<string, ActivityByDay>();
  const day = (planId: string, date: string) => {
    const plan = byPlan.get(planId) ?? {};
    byPlan.set(planId, plan);
    return (plan[date] ??= { tasks: 0, habits: 0 });
  };
  for (const task of tasks) {
    day(task.milestone.goal.planId, toDateKey(todayInTimeZone(timeZone, task.doneAt!))).tasks++;
  }
  for (const log of habits) day(log.goal.planId, toDateKey(log.date)).habits++;
  return mergeVersions([...byPlan.values()]);
}
