"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { addDays, PLAN_DAYS, PLAN_WEEKS } from "@/lib/dates";
import { db } from "@/lib/db";
import { answersSchema, COMMON_QUESTIONS, GOAL_COUNT, goalsSchema, type Answers } from "@/lib/onboarding";
import { hasActivePlan, latestArchivedPlan } from "@/lib/plan";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

export type GoalsFormState = { errors?: (string | null)[] };

// Step 1. Changing the goals discards the questions generated for the old ones.
export async function saveGoals(_prev: GoalsFormState, formData: FormData): Promise<GoalsFormState> {
  const userId = await requireUserId();
  if (await hasActivePlan(userId)) redirect("/dashboard");

  const values = Array.from({ length: GOAL_COUNT }, (_, i) => String(formData.get(`goal${i}`) ?? ""));
  const parsed = goalsSchema.safeParse(values);
  if (!parsed.success) {
    const errors: (string | null)[] = values.map(() => null);
    for (const issue of parsed.error.issues) {
      const index = issue.path[0];
      if (typeof index === "number") errors[index] ??= issue.message;
    }
    return { errors };
  }

  const goals = parsed.data;
  const existing = await db.onboarding.findUnique({ where: { userId } });
  const unchanged = existing && existing.goals.join("\n") === goals.join("\n");
  if (!unchanged) {
    const reset = onboardingFor(goals, commonAnswers(existing?.answers));
    await db.onboarding.upsert({ where: { userId }, update: reset, create: { userId, ...reset } });
  }
  redirect("/onboarding/questions");
}

/** The answers to the schedule questions, which stay when the goals change. */
function commonAnswers(stored: unknown): Answers {
  const previous = answersSchema.safeParse(stored ?? {});
  if (!previous.success) return {};
  return Object.fromEntries(COMMON_QUESTIONS.flatMap((q) => (previous.data[q.id] ? [[q.id, previous.data[q.id]]] : [])));
}

function onboardingFor(goals: string[], answers: Answers) {
  return { goals, questions: Prisma.DbNull, followUps: Prisma.DbNull, answers };
}

// Step 2: saved after every screen, so closing the tab loses nothing.
export async function saveAnswers(answers: Answers): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const parsed = answersSchema.safeParse(answers);
  if (!parsed.success) return { error: "Не удалось сохранить ответы" };

  const onboarding = await db.onboarding.findUnique({ where: { userId } });
  if (!onboarding) return { error: "Сначала введи цели" };
  const merged = { ...(onboarding.answers as Answers | null), ...parsed.data };
  await db.onboarding.update({ where: { userId }, data: { answers: merged } });
  return {};
}

// Step 3: edits to the draft plan.

const titleSchema = z.string().trim().min(1, "Название не может быть пустым").max(200);
const draftOwner = (userId: string) => ({ userId, status: "DRAFT" as const });

export async function renameDraftItem(
  kind: "goal" | "milestone" | "task",
  id: string,
  title: string,
): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const data = { title: parsed.data };
  const { count } =
    kind === "goal"
      ? await db.goal.updateMany({ where: { id, plan: draftOwner(userId) }, data })
      : kind === "milestone"
        ? await db.milestone.updateMany({ where: { id, goal: { plan: draftOwner(userId) } }, data })
        : await db.task.updateMany({ where: { id, milestone: { goal: { plan: draftOwner(userId) } } }, data });
  if (count === 0) return { error: "Не найдено" };
  revalidatePath("/onboarding/preview");
  return {};
}

export async function deleteDraftTask(taskId: string): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const { count } = await db.task.deleteMany({
    where: { id: taskId, milestone: { goal: { plan: draftOwner(userId) } } },
  });
  if (count === 0) return { error: "Не найдено" };
  revalidatePath("/onboarding/preview");
  return {};
}

export async function addDraftTask(milestoneId: string, week: number, title: string): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const parsed = titleSchema.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!Number.isInteger(week) || week < 1 || week > PLAN_WEEKS) return { error: "Неверная неделя" };

  const milestone = await db.milestone.findFirst({
    where: { id: milestoneId, goal: { plan: draftOwner(userId) } },
    select: { id: true },
  });
  if (!milestone) return { error: "Не найдено" };
  await db.task.create({ data: { milestoneId, week, title: parsed.data } });
  revalidatePath("/onboarding/preview");
  return {};
}

// DRAFT → ACTIVE; a previous active plan goes to ARCHIVED. The 26 weeks start today.
export async function acceptPlan(planId: string): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const draft = await db.plan.findFirst({ where: { id: planId, ...draftOwner(userId) }, select: { id: true } });
  if (!draft) return { error: "Черновик плана не найден" };

  const startDate = await getToday();
  await db.$transaction([
    db.plan.updateMany({
      where: { userId, status: "ACTIVE" },
      data: { status: "ARCHIVED", archivedAt: new Date(), archiveNote: "Заменён новым планом" },
    }),
    db.plan.update({
      where: { id: planId },
      data: { status: "ACTIVE", startDate, endDate: addDays(startDate, PLAN_DAYS - 1) },
    }),
    db.onboarding.deleteMany({ where: { userId } }),
  ]);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

// ---- Starting over and going back ----

/**
 * Sends the active plan to the archive and opens onboarding with its three goals and the schedule
 * answers filled in, to be changed or kept. Until a new plan is accepted, the old one can come back.
 */
export async function startOver(): Promise<never> {
  const userId = await requireUserId();
  const plan = await db.plan.findFirst({
    where: { userId, status: "ACTIVE" },
    select: { id: true, answers: true, goals: { orderBy: { order: "asc" }, select: { title: true } } },
  });
  if (!plan) redirect("/onboarding");

  const reset = onboardingFor(
    plan.goals.map((g) => g.title),
    commonAnswers((plan.answers as { answers?: unknown } | null)?.answers),
  );
  await db.$transaction([
    db.plan.update({
      where: { id: plan.id },
      data: { status: "ARCHIVED", archivedAt: new Date(), archiveNote: "Пользователь начал заново" },
    }),
    db.plan.deleteMany({ where: { userId, status: "DRAFT" } }),
    db.goalReplacement.deleteMany({ where: { userId } }),
    db.planProposal.deleteMany({ where: { userId } }),
    db.onboarding.upsert({ where: { userId }, update: reset, create: { userId, ...reset } }),
  ]);
  revalidatePath("/", "layout");
  redirect("/onboarding");
}

/** Brings back the most recently archived version of the plan. */
export async function restorePreviousPlan(): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const previous = await latestArchivedPlan(userId);
  if (!previous) return { error: "Прежних версий плана нет" };
  return restoreVersion(userId, previous.id);
}

/** Brings back one archived version of the plan, chosen in the list of versions. */
export async function restorePlanVersion(planId: string): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const version = await db.plan.findFirst({ where: { id: planId, userId, status: "ARCHIVED" }, select: { id: true } });
  if (!version) return { error: "Эта версия не найдена — обнови страницу" };
  return restoreVersion(userId, version.id);
}

/**
 * Makes an archived plan active again, with its goals, tasks and marks. The plan active until now
 * (if any) goes to the archive, so the step can be undone the same way.
 */
async function restoreVersion(userId: string, planId: string): Promise<never> {
  await db.$transaction([
    db.plan.updateMany({
      where: { userId, status: "ACTIVE" },
      data: { status: "ARCHIVED", archivedAt: new Date(), archiveNote: "Заменён другой версией" },
    }),
    db.plan.update({ where: { id: planId }, data: { status: "ACTIVE", archivedAt: null, archiveNote: null } }),
    db.plan.deleteMany({ where: { userId, status: "DRAFT" } }),
    db.onboarding.deleteMany({ where: { userId } }),
    db.goalReplacement.deleteMany({ where: { userId } }),
    db.planProposal.deleteMany({ where: { userId } }),
  ]);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
