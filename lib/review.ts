import "server-only";
import type { GoalType } from "@/generated/prisma/enums";
import { daysBetween, planPosition, PLAN_WEEKS, todayInTimeZone, toDateKey, weekRange } from "@/lib/dates";
import { db } from "@/lib/db";
import { getJournal } from "@/lib/journal";
import { getTimeZone, getToday } from "@/lib/today";

type ReviewTask = { id: string; title: string; week: number };

export type GoalWeek = {
  id: string;
  order: number;
  title: string;
  type: GoalType;
  /** Tasks planned for the week. */
  planned: { done: number; total: number };
  undone: ReviewTask[];
  /** Tasks marked done during the week, whatever week they were planned for. */
  doneInWeek: number;
  /** Tasks planned for this week or earlier that were moved past it. */
  moved: ReviewTask[];
  next: ReviewTask[];
  habit: { title: string; done: number; perWeek: number } | null;
  metric: { unit: string; first: number | null; last: number | null; target: number } | null;
};

export type WeekReview = {
  week: number;
  currentWeek: number;
  from: string;
  to: string;
  /** The week is over, or today is its last day. */
  complete: boolean;
  goals: GoalWeek[];
  journal: { entries: number; averageMood: number | null };
  /** Undone tasks of the week can be moved to the next one (this week or last). */
  canMoveUndone: boolean;
};

/**
 * The review of one plan week. Without `week`: the current week on its last day, otherwise the
 * week before (the current one in the plan's first week).
 */
export async function getWeekReview(userId: string, requestedWeek?: number): Promise<WeekReview | null> {
  const [today, timeZone] = await Promise.all([getToday(), getTimeZone()]);
  const plan = await db.plan.findFirst({
    where: { userId, status: "ACTIVE" },
    select: { id: true, startDate: true },
  });
  if (!plan) return null;

  const position = planPosition(plan.startDate, today);
  const currentWeek = position.week;
  const [, currentEnd] = weekRange(plan.startDate, currentWeek);
  const lastDay = position.finished || daysBetween(today, currentEnd) <= 0;
  const defaultWeek = lastDay || currentWeek === 1 ? currentWeek : currentWeek - 1;
  const week =
    requestedWeek && Number.isInteger(requestedWeek) && requestedWeek >= 1 && requestedWeek <= currentWeek
      ? requestedWeek
      : defaultWeek;
  const [fromDate, toDate] = weekRange(plan.startDate, week);
  const from = toDateKey(fromDate);
  const to = toDateKey(toDate);

  const [goals, journal] = await Promise.all([
    db.goal.findMany({
      where: { planId: plan.id },
      orderBy: { order: "asc" },
      include: {
        milestones: { include: { tasks: { orderBy: [{ week: "asc" }, { id: "asc" }] } } },
        habitLogs: { where: { date: { gte: fromDate, lte: toDate } }, select: { id: true } },
        metricLogs: { where: { date: { lte: toDate } }, orderBy: [{ date: "asc" }, { id: "asc" }] },
      },
    }),
    getJournal(userId, { since: fromDate }),
  ]);

  const dayOf = (moment: Date) => toDateKey(todayInTimeZone(timeZone, moment));
  const weekJournal = journal.filter((e) => e.date >= from && e.date <= to);
  const moods = weekJournal.flatMap((e) => (e.mood ? [e.mood] : []));

  return {
    week,
    currentWeek,
    from,
    to,
    complete: week < currentWeek || lastDay,
    goals: goals.map((goal) => {
      const tasks = goal.milestones.flatMap((m) => m.tasks);
      const line = (t: (typeof tasks)[number]): ReviewTask => ({ id: t.id, title: t.title, week: t.week });
      const planned = tasks.filter((t) => t.week === week);
      const metricBefore = goal.metricLogs.filter((l) => toDateKey(l.date) < from).at(-1);
      const metricIn = goal.metricLogs.filter((l) => toDateKey(l.date) >= from);
      return {
        id: goal.id,
        order: goal.order,
        title: goal.title,
        type: goal.type,
        planned: { done: planned.filter((t) => t.doneAt).length, total: planned.length },
        undone: planned.filter((t) => !t.doneAt).map(line),
        doneInWeek: tasks.filter((t) => t.doneAt && dayOf(t.doneAt) >= from && dayOf(t.doneAt) <= to).length,
        moved: tasks.filter((t) => t.plannedWeek !== null && t.plannedWeek <= week && t.week > week).map(line),
        next: tasks.filter((t) => t.week === week + 1).map(line),
        habit: goal.habitTitle
          ? { title: goal.habitTitle, done: goal.habitLogs.length, perWeek: goal.habitPerWeek ?? 7 }
          : null,
        metric:
          goal.metricTarget !== null
            ? {
                unit: goal.metricUnit ?? "",
                first: metricBefore?.value ?? goal.metricStart ?? null,
                last: metricIn.at(-1)?.value ?? null,
                target: goal.metricTarget,
              }
            : null,
      };
    }),
    journal: {
      entries: weekJournal.length,
      averageMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    },
    canMoveUndone: week < PLAN_WEEKS && week >= currentWeek - 1 && !position.finished,
  };
}
