"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { findReplacement, replacementStartWeek, ReplaceStateError } from "@/lib/ai/replace";
import { MONTH_WEEKS, planPosition } from "@/lib/dates";
import { db } from "@/lib/db";
import { answersSchema, GOAL_MAX_LENGTH, GOAL_MIN_LENGTH, type Answers } from "@/lib/onboarding";
import { archiveCopyOfPlan, goalRows, insertGoals } from "@/lib/plan";
import type { ReplacementDraft } from "@/lib/replace";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

type ActionResult = { error?: string };

const activePlan = (userId: string) => ({ userId, status: "ACTIVE" as const });
const NOT_FOUND = { error: "Не найдено — обнови страницу" };

// ---- Editing the active plan ----

const titleSchema = z.string().trim().min(1, "Название не может быть пустым").max(200, "До 200 символов");

export async function renamePlanItem(
  kind: "goal" | "milestone" | "task",
  id: string,
  title: string,
): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const data = { title: parsed.data };
  const { count } =
    kind === "goal"
      ? await db.goal.updateMany({ where: { id, plan: activePlan(userId) }, data })
      : kind === "milestone"
        ? await db.milestone.updateMany({ where: { id, goal: { plan: activePlan(userId) } }, data })
        : await db.task.updateMany({ where: { id, milestone: { goal: { plan: activePlan(userId) } } }, data });
  if (count === 0) return NOT_FOUND;
  revalidatePath("/", "layout");
  return {};
}

/** A new task in a month-stage, on one of that month's weeks. */
export async function addPlanTask(milestoneId: string, week: number, title: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const milestone = await db.milestone.findFirst({
    where: { id: milestoneId, goal: { plan: activePlan(userId) } },
    select: { month: true },
  });
  if (!milestone) return NOT_FOUND;
  const [from, to] = MONTH_WEEKS[milestone.month - 1] ?? [0, -1];
  if (!Number.isInteger(week) || week < from || week > to)
    return { error: `Неделя месяца ${milestone.month}: ${from}–${to}` };

  await db.task.create({ data: { milestoneId, week, title: parsed.data } });
  revalidatePath("/", "layout");
  return {};
}

// ---- Replacing a goal: new goal → questions → AI plan from this week → confirm ----

const newGoalSchema = z
  .string()
  .trim()
  .min(GOAL_MIN_LENGTH, `Цель — от ${GOAL_MIN_LENGTH} символов`)
  .max(GOAL_MAX_LENGTH, `Цель — до ${GOAL_MAX_LENGTH} символов`);

/** Starts (or restarts with a new text) the replacement of a goal. */
export async function startReplacement(goalId: string, title: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = newGoalSchema.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const goal = await db.goal.findFirst({
    where: { id: goalId, plan: activePlan(userId) },
    select: { id: true, plan: { select: { startDate: true } } },
  });
  if (!goal) return NOT_FOUND;
  try {
    await replacementStartWeek(goal.plan);
  } catch (error) {
    if (error instanceof ReplaceStateError) return { error: error.message };
    throw error;
  }

  const existing = await db.goalReplacement.findUnique({ where: { userId }, select: { goalId: true, title: true } });
  if (existing?.goalId === goalId && existing.title === parsed.data) return {};

  // A new text for the goal discards the questions, answers and plan made for the old one.
  const reset = { goalId, title: parsed.data, questions: Prisma.DbNull, answers: Prisma.DbNull, draft: Prisma.DbNull };
  await db.goalReplacement.upsert({ where: { userId }, update: reset, create: { userId, ...reset } });
  return {};
}

/** Saved after every change of screen, like the onboarding answers. */
export async function saveReplacementAnswers(answers: Answers): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = answersSchema.safeParse(answers);
  if (!parsed.success) return { error: "Не удалось сохранить ответы" };

  const replacement = await findReplacement(userId);
  if (!replacement) return { error: "Замена цели не начата — обнови страницу" };
  const merged = { ...(replacement.answers as Answers | null), ...parsed.data };
  await db.goalReplacement.update({ where: { userId }, data: { answers: merged } });
  return {};
}

export async function cancelReplacement(): Promise<never> {
  const userId = await requireUserId();
  const replacement = await db.goalReplacement.findUnique({ where: { userId }, select: { goalId: true } });
  await db.goalReplacement.deleteMany({ where: { userId } });
  redirect(replacement ? `/goals/${replacement.goalId}` : "/dashboard");
}

/**
 * Swaps the old goal for the new one. The plan as it was is kept first as an archived copy, so it
 * can be brought back; the other two goals and their marks stay as they are.
 */
export async function applyReplacement(): Promise<ActionResult> {
  const userId = await requireUserId();
  const replacement = await findReplacement(userId);
  if (!replacement?.draft) return { error: "План новой цели не найден — собери его заново" };

  const { plan, order } = replacement.goal;
  const draft = replacement.draft as ReplacementDraft;
  const { week, finished } = planPosition(plan.startDate, await getToday());
  if (finished) return { error: "План уже завершён — цель в нём не заменить" };
  // The draft starts at the week it was made in; tasks of a week that has passed would start overdue.
  if (week !== draft.fromWeek) return { error: "С тех пор началась новая неделя — пересобери план цели" };

  await archiveCopyOfPlan(plan.id, `Перед заменой цели «${replacement.goal.title}»`);
  const rows = goalRows(draft.goal, plan.id, order, draft.fromWeek);
  await db.$transaction(
    [
      db.goalReplacement.delete({ where: { userId } }),
      // Removes the old goal's stages, tasks and logs with it.
      db.goal.delete({ where: { id: replacement.goalId } }),
      ...insertGoals([rows]),
    ],
    { timeout: 20_000 },
  );

  revalidatePath("/", "layout");
  redirect(`/goals/${rows.goal.id}`);
}
