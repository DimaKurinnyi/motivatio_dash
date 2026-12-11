import "server-only";
import type { GoalType } from "@/generated/prisma/enums";
import { planHeatmap, streak, type HeatCell, type Streak } from "@/lib/activity";
import { getActivity } from "@/lib/activity-data";
import { addDays, planPosition, toDateKey, weekRange, type PlanPosition } from "@/lib/dates";
import { isBodyWeightGoal, mergeWeighIns, weightTrend } from "@/lib/body";
import { db } from "@/lib/db";
import { getJournal, type JournalEntryView } from "@/lib/journal";
import { latestArchivedPlan } from "@/lib/plan";
import { expectedProgress, goalProgress, overallProgress } from "@/lib/progress";
import { getTimeZone, getToday } from "@/lib/today";

// View models for the dashboard and goal pages: plain, serializable data for client components.

export type TaskView = {
  id: string;
  title: string;
  week: number;
  month: number;
  done: boolean;
  goalId: string;
  goalTitle: string;
};

export type MilestoneView = {
  id: string;
  month: number;
  title: string;
  done: number;
  total: number;
  tasks: TaskView[];
};

export type HabitView = {
  goalId: string;
  goalTitle: string;
  title: string;
  perWeek: number;
  doneToday: boolean;
  thisWeek: number;
  /** The last 7 days, oldest first. */
  lastDays: { date: string; done: boolean }[];
};

export type MetricView = {
  unit: string;
  start: number;
  target: number;
  /** The latest value; for a body-weight goal the 7-day average weight instead (see `trend`). */
  last: number | null;
  /** `last` is the weight trend of a body-weight goal, not a single weigh-in. */
  trend: boolean;
  logs: { id: string; date: string; value: number }[];
};

export type GoalView = {
  id: string;
  order: number;
  title: string;
  type: GoalType;
  successCriteria: string;
  assumptions: string[];
  progress: number;
  /** Where the goal should be by the start of this week, 0..1. */
  expected: number;
  tasksDone: number;
  tasksTotal: number;
  /** Tasks planned for weeks before the current one. */
  tasksDue: number;
  /** The goal's first plan week: 1, or later for a goal that replaced another mid-plan. */
  startWeek: number;
  /** The first day of `startWeek`. */
  startDate: string;
  currentMilestone: MilestoneView | null;
  milestones: MilestoneView[];
  metric: MetricView | null;
  habit: HabitView | null;
};

export type DashboardView = {
  planId: string;
  startDate: string;
  today: string;
  weeklyHours: number;
  position: PlanPosition;
  progress: number;
  expected: number;
  goals: GoalView[];
  /** Tasks of the current week, plus unfinished ones from earlier weeks. */
  weekTasks: TaskView[];
  overdueTasks: TaskView[];
  habits: HabitView[];
  /** The version "back to the previous plan" would restore, if there is one. */
  previousPlan: { archivedOn: string; goals: string[] } | null;
  streak: Streak;
  /** Actions per day over the plan's 26 weeks, a week per column. */
  heatmap: HeatCell[][];
  journalToday: JournalEntryView | null;
};

// The streak may have begun before the current plan: look back further than one plan.
const STREAK_LOOKBACK_DAYS = 400;

export async function getDashboard(userId: string): Promise<DashboardView | null> {
  const [today, timeZone] = await Promise.all([getToday(), getTimeZone()]);
  const [plan, previous, activity, journal, diaryWeights] = await Promise.all([
    db.plan.findFirst({
      where: { userId, status: "ACTIVE" },
      include: {
        goals: {
          orderBy: { order: "asc" },
          include: {
            milestones: {
              orderBy: { month: "asc" },
              include: { tasks: { orderBy: [{ week: "asc" }, { id: "asc" }] } },
            },
            metricLogs: { orderBy: [{ date: "asc" }, { id: "asc" }] },
            habitLogs: { where: { date: { gte: addDays(today, -13) } } },
          },
        },
      },
    }),
    latestArchivedPlan(userId),
    getActivity(userId, addDays(today, -STREAK_LOOKBACK_DAYS), timeZone),
    getJournal(userId, { since: today, take: 1 }),
    db.healthDay.findMany({
      where: { userId, weight: { not: null }, date: { gte: addDays(today, -60), lte: today } },
      select: { date: true, weight: true },
    }),
  ]);
  const diary = diaryWeights.map((d) => ({ date: toDateKey(d.date), value: d.weight! }));
  if (!plan) return null;

  const position = planPosition(plan.startDate, today);
  const [weekStart, weekEnd] = weekRange(plan.startDate, position.week);
  const todayKey = toDateKey(today);

  const goals: GoalView[] = plan.goals.map((goal) => {
    const milestones: MilestoneView[] = goal.milestones.map((m) => {
      const tasks = m.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        week: t.week,
        month: m.month,
        done: t.doneAt !== null,
        goalId: goal.id,
        goalTitle: goal.title,
      }));
      return {
        id: m.id,
        month: m.month,
        title: m.title,
        done: tasks.filter((t) => t.done).length,
        total: tasks.length,
        tasks,
      };
    });
    const tasksDone = milestones.reduce((sum, m) => sum + m.done, 0);
    const tasksTotal = milestones.reduce((sum, m) => sum + m.total, 0);
    const tasksDue = milestones.reduce((sum, m) => sum + m.tasks.filter((t) => t.week < position.week).length, 0);
    const { startWeek } = goal;

    const logs = goal.metricLogs.map((l) => ({ id: l.id, date: toDateKey(l.date), value: l.value }));
    // A single weigh-in swings with water and salt, so a body-weight goal moves with the trend.
    const trend = isBodyWeightGoal(goal);
    const metric: MetricView | null =
      goal.metricStart !== null && goal.metricTarget !== null
        ? {
            unit: goal.metricUnit ?? "",
            start: goal.metricStart,
            target: goal.metricTarget,
            last: trend ? weightTrend(mergeWeighIns(logs, diary)) : (logs.at(-1)?.value ?? null),
            trend,
            logs,
          }
        : null;

    const habitDates = new Set(goal.habitLogs.map((l) => toDateKey(l.date)));
    const habit: HabitView | null = goal.habitTitle
      ? {
          goalId: goal.id,
          goalTitle: goal.title,
          title: goal.habitTitle,
          perWeek: goal.habitPerWeek ?? 7,
          doneToday: habitDates.has(todayKey),
          thisWeek: goal.habitLogs.filter((l) => l.date >= weekStart && l.date <= weekEnd).length,
          lastDays: Array.from({ length: 7 }, (_, i) => {
            const date = toDateKey(addDays(today, i - 6));
            return { date, done: habitDates.has(date) };
          }),
        }
      : null;

    const progressInput = {
      type: goal.type,
      tasksDone,
      tasksTotal,
      metricStart: goal.metricStart,
      metricTarget: goal.metricTarget,
      metricLast: metric?.last ?? null,
    };

    return {
      id: goal.id,
      order: goal.order,
      title: goal.title,
      type: goal.type,
      successCriteria: goal.successCriteria,
      assumptions: goal.assumptions,
      progress: goalProgress(progressInput),
      expected: expectedProgress({ ...progressInput, tasksDue, startWeek }, position),
      tasksDone,
      tasksTotal,
      tasksDue,
      startWeek,
      startDate: toDateKey(weekRange(plan.startDate, startWeek)[0]),
      currentMilestone: milestones.find((m) => m.month === position.month) ?? null,
      milestones,
      metric,
      habit,
    };
  });

  const allTasks = goals.flatMap((g) => g.milestones.flatMap((m) => m.tasks));

  return {
    planId: plan.id,
    startDate: toDateKey(plan.startDate),
    today: todayKey,
    weeklyHours: plan.weeklyHours,
    position,
    progress: overallProgress(goals.map((g) => g.progress)),
    expected: overallProgress(goals.map((g) => g.expected)),
    goals,
    weekTasks: allTasks.filter((t) => t.week === position.week),
    overdueTasks: allTasks.filter((t) => t.week < position.week && !t.done),
    habits: goals.flatMap((g) => (g.habit ? [g.habit] : [])),
    previousPlan: previous && { archivedOn: previous.archivedOn, goals: previous.goals },
    streak: streak(activity, todayKey),
    heatmap: planHeatmap(toDateKey(plan.startDate), todayKey, activity),
    journalToday: journal.find((entry) => entry.date === todayKey) ?? null,
  };
}
