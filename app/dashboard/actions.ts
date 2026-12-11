"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseDateKey, PLAN_WEEKS } from "@/lib/dates";
import { syncGoalToDiary } from "@/lib/body-data";
import { db } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

type ActionResult = { error?: string };

const activePlan = (userId: string) => ({ userId, status: "ACTIVE" as const });
const NOT_FOUND = { error: "Не найдено — обнови страницу" };

function done(): ActionResult {
  // The dashboard and goal pages show the same tasks, logs and progress.
  revalidatePath("/", "layout");
  return {};
}

async function findTask(userId: string, taskId: string) {
  return db.task.findFirst({
    where: { id: taskId, milestone: { goal: { plan: activePlan(userId) } } },
    select: { id: true, week: true, doneAt: true, plannedWeek: true },
  });
}

export async function toggleTask(taskId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const task = await findTask(userId, taskId);
  if (!task) return NOT_FOUND;
  await db.task.update({ where: { id: task.id }, data: { doneAt: task.doneAt ? null : new Date() } });
  return done();
}

export async function moveTaskToNextWeek(taskId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const task = await findTask(userId, taskId);
  if (!task) return NOT_FOUND;
  if (task.week >= PLAN_WEEKS) return { error: "Это последняя неделя плана" };
  // The first planned week stays recorded, for "moved" in the weekly review.
  await db.task.update({
    where: { id: task.id },
    data: { week: task.week + 1, plannedWeek: task.plannedWeek ?? task.week },
  });
  return done();
}

export async function deleteTask(taskId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const task = await findTask(userId, taskId);
  if (!task) return NOT_FOUND;
  await db.task.delete({ where: { id: task.id } });
  return done();
}

async function findGoal(userId: string, goalId: string) {
  return db.goal.findFirst({
    where: { id: goalId, plan: activePlan(userId) },
    select: { id: true, metricStart: true, habitTitle: true, plan: { select: { startDate: true } } },
  });
}

/** A date the user may log for: from the plan start up to today. */
async function parseLogDate(dateKey: string, planStart: Date): Promise<Date | { error: string }> {
  const date = parseDateKey(dateKey);
  if (!date) return { error: "Неверная дата" };
  if (date > (await getToday())) return { error: "Дата не может быть в будущем" };
  if (date < planStart) return { error: "Дата раньше старта плана" };
  return date;
}

const metricValueSchema = z.number().finite().gt(-1e9).lt(1e9);

export async function logMetric(goalId: string, value: number, dateKey: string): Promise<ActionResult> {
  const userId = await requireUserId();
  if (!metricValueSchema.safeParse(value).success) return { error: "Введи число" };
  const goal = await findGoal(userId, goalId);
  if (!goal || goal.metricStart === null) return NOT_FOUND;
  const date = await parseLogDate(dateKey, goal.plan.startDate);
  if ("error" in date) return date;
  await db.metricLog.create({ data: { goalId, value, date } });
  await syncGoalToDiary(userId, goalId, date);
  return done();
}

export async function deleteMetricLog(logId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const log = await db.metricLog.findFirst({
    where: { id: logId, goal: { plan: activePlan(userId) } },
    select: { goalId: true, date: true },
  });
  if (!log) return NOT_FOUND;
  await db.metricLog.delete({ where: { id: logId } });
  await syncGoalToDiary(userId, log.goalId, log.date);
  return done();
}

/** Marks the habit as done on that day, or unmarks it if it already was. */
export async function logHabit(goalId: string, dateKey: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const goal = await findGoal(userId, goalId);
  if (!goal || !goal.habitTitle) return NOT_FOUND;
  const date = await parseLogDate(dateKey, goal.plan.startDate);
  if ("error" in date) return date;

  const { count } = await db.habitLog.deleteMany({ where: { goalId, date } });
  if (count === 0) await db.habitLog.createMany({ data: [{ goalId, date }], skipDuplicates: true });
  return done();
}
