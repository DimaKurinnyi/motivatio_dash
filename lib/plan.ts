import "server-only";
import { randomUUID } from "node:crypto";
import type { GoalType } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { AiGoalType, PlanGoal, PlanResponse } from "@/lib/ai/schemas";
import { addDays, PLAN_DAYS, todayInTimeZone, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { getTimeZone } from "@/lib/today";

export function toGoalType(type: AiGoalType): GoalType {
  return type.toUpperCase() as GoalType;
}

export async function hasActivePlan(userId: string): Promise<boolean> {
  const plan = await db.plan.findFirst({ where: { userId, status: "ACTIVE" }, select: { id: true } });
  return plan !== null;
}

// Plans go into the database as one multi-row insert per table, so a save takes the same handful
// of round trips however many tasks there are: a nested create sends one INSERT per row (~170),
// which ran past the transaction timeout on a remote database.
// Goals and milestones get ids here (they are sorted by `order` and `month`); tasks keep the
// default cuid, because they are sorted by [week, id] and cuids grow in creation order.

type GoalRows = {
  goal: Prisma.GoalCreateManyInput;
  milestones: Prisma.MilestoneCreateManyInput[];
  tasks: Prisma.TaskCreateManyInput[];
};

/** Rows for one goal of an AI plan; a goal that replaces another mid-plan starts in a later week. */
export function goalRows(goal: PlanGoal, planId: string, order: number, startWeek = 1): GoalRows {
  const goalId = randomUUID();
  const milestones: Prisma.MilestoneCreateManyInput[] = [];
  const tasks: Prisma.TaskCreateManyInput[] = [];
  for (const milestone of [...goal.milestones].sort((a, b) => a.month - b.month)) {
    const milestoneId = randomUUID();
    milestones.push({ id: milestoneId, goalId, month: milestone.month, title: milestone.title.trim() });
    for (const task of [...milestone.tasks].sort((a, b) => a.week - b.week)) {
      tasks.push({ milestoneId, week: task.week, title: task.title.trim() });
    }
  }
  return {
    goal: {
      id: goalId,
      planId,
      order,
      title: goal.title.trim(),
      type: toGoalType(goal.type),
      successCriteria: goal.successCriteria.trim(),
      assumptions: goal.assumptions,
      metricUnit: goal.metric?.unit ?? null,
      metricStart: goal.metric?.start ?? null,
      metricTarget: goal.metric?.target ?? null,
      habitTitle: goal.habit?.title ?? null,
      habitPerWeek: goal.habit?.timesPerWeek ?? null,
      weeklyHours: goal.weeklyHours,
      startWeek,
    },
    milestones,
    tasks,
  };
}

/** The inserts for a set of goals, in dependency order. */
export function insertGoals(rows: GoalRows[]) {
  return [
    db.goal.createMany({ data: rows.map((r) => r.goal) }),
    db.milestone.createMany({ data: rows.flatMap((r) => r.milestones) }),
    db.task.createMany({ data: rows.flatMap((r) => r.tasks) }),
  ];
}

/** Replaces the user's draft with a new one built from the AI answer. */
export async function saveDraftPlan(
  userId: string,
  input: {
    plan: PlanResponse;
    raw: unknown;
    answers: Prisma.InputJsonValue;
    promptVersion: string;
    weeklyHours: number;
    startDate: Date;
  },
): Promise<string> {
  const { plan, startDate } = input;
  const planId = randomUUID();
  const rows = plan.goals.map((goal, order) => goalRows(goal, planId, order));

  await db.$transaction(
    [
      db.plan.deleteMany({ where: { userId, status: "DRAFT" } }),
      db.plan.create({
        data: {
          id: planId,
          userId,
          status: "DRAFT",
          startDate,
          endDate: addDays(startDate, PLAN_DAYS - 1),
          weeklyHours: input.weeklyHours,
          answers: input.answers,
          rawAi: input.raw as Prisma.InputJsonValue,
          promptVersion: input.promptVersion,
        },
        select: { id: true },
      }),
      ...insertGoals(rows),
    ],
    // The plan behind this save took a paid AI call; give a slow network room before giving up.
    { timeout: 20_000 },
  );
  return planId;
}

/**
 * Saves a full copy of a plan as ARCHIVED: goals, stages, tasks with their done marks, metric and
 * habit logs. Taken before a change that deletes data, so the old version can be brought back.
 */
export async function archiveCopyOfPlan(planId: string, note: string): Promise<string> {
  const plan = await db.plan.findUniqueOrThrow({
    where: { id: planId },
    include: {
      goals: {
        include: {
          milestones: { include: { tasks: { orderBy: [{ week: "asc" }, { id: "asc" }] } } },
          metricLogs: true,
          habitLogs: true,
        },
      },
    },
  });

  const copyId = randomUUID();
  const goals: Prisma.GoalCreateManyInput[] = [];
  const milestones: Prisma.MilestoneCreateManyInput[] = [];
  const tasks: Prisma.TaskCreateManyInput[] = [];
  const metricLogs: Prisma.MetricLogCreateManyInput[] = [];
  const habitLogs: Prisma.HabitLogCreateManyInput[] = [];

  for (const {
    milestones: goalMilestones,
    metricLogs: goalMetricLogs,
    habitLogs: goalHabitLogs,
    ...goal
  } of plan.goals) {
    const goalId = randomUUID();
    goals.push({ ...goal, id: goalId, planId: copyId });
    for (const { tasks: milestoneTasks, ...milestone } of goalMilestones) {
      const milestoneId = randomUUID();
      milestones.push({ ...milestone, id: milestoneId, goalId });
      for (const task of milestoneTasks) {
        tasks.push({ milestoneId, week: task.week, title: task.title, doneAt: task.doneAt, plannedWeek: task.plannedWeek });
      }
    }
    for (const log of goalMetricLogs) metricLogs.push({ goalId, value: log.value, date: log.date });
    for (const log of goalHabitLogs) habitLogs.push({ goalId, date: log.date });
  }

  await db.$transaction(
    [
      db.plan.create({
        data: {
          id: copyId,
          userId: plan.userId,
          status: "ARCHIVED",
          archivedAt: new Date(),
          archiveNote: note,
          startDate: plan.startDate,
          endDate: plan.endDate,
          weeklyHours: plan.weeklyHours,
          answers: plan.answers as Prisma.InputJsonValue,
          rawAi: plan.rawAi as Prisma.InputJsonValue,
          promptVersion: plan.promptVersion,
        },
        select: { id: true },
      }),
      db.goal.createMany({ data: goals }),
      db.milestone.createMany({ data: milestones }),
      db.task.createMany({ data: tasks }),
      db.metricLog.createMany({ data: metricLogs }),
      db.habitLog.createMany({ data: habitLogs }),
    ],
    { timeout: 20_000 },
  );
  return copyId;
}

/** The most recently archived version of the user's plan, the one "back to the previous plan" restores. */
export async function latestArchivedPlan(
  userId: string,
): Promise<{ id: string; archivedOn: string; goals: string[] } | null> {
  const [plan, timeZone] = await Promise.all([
    db.plan.findFirst({
      where: { userId, status: "ARCHIVED" },
      orderBy: [{ archivedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: {
        id: true,
        archivedAt: true,
        createdAt: true,
        goals: { orderBy: { order: "asc" }, select: { title: true } },
      },
    }),
    getTimeZone(),
  ]);
  if (!plan) return null;
  return {
    id: plan.id,
    // The calendar day in the user's time zone, like every other date in the app.
    archivedOn: toDateKey(todayInTimeZone(timeZone, plan.archivedAt ?? plan.createdAt)),
    goals: plan.goals.map((g) => g.title),
  };
}
