"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { loadReplanContext, ReplanStateError } from "@/lib/ai/replan";
import { monthForWeek } from "@/lib/dates";
import { db } from "@/lib/db";
import { archiveCopyOfPlan } from "@/lib/plan";
import type { ProposalData } from "@/lib/replan";
import { requireUserId } from "@/lib/session";

/**
 * Applies the AI proposal: the plan as it was is kept as an archived version first; then, in each
 * goal of the proposal, all undone tasks give way to the proposed ones and stage titles are updated.
 * Done tasks stay where they are.
 */
export async function applyProposal(): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const proposal = await db.planProposal.findUnique({ where: { userId } });
  if (!proposal) return { error: "Предложение не найдено — попроси ИИ ещё раз" };

  let context;
  try {
    context = await loadReplanContext(userId, proposal.goalId);
  } catch (error) {
    if (error instanceof ReplanStateError) return { error: error.message };
    throw error;
  }
  const { plan, fromWeek, scoped, fingerprint } = context;
  if (plan.id !== proposal.planId) return { error: "Активный план сменился — попроси ИИ ещё раз" };
  if (fromWeek !== proposal.fromWeek) return { error: "Началась новая неделя — попроси ИИ ещё раз" };
  if (fingerprint !== proposal.fingerprint) {
    return { error: "После предложения задачи изменились — попроси ИИ ещё раз, чтобы он учёл правки" };
  }

  const data = proposal.data as unknown as ProposalData;
  const newMilestones: Prisma.MilestoneCreateManyInput[] = [];
  const renames: Prisma.PrismaPromise<unknown>[] = [];
  const tasks: Prisma.TaskCreateManyInput[] = [];
  for (const goalProposal of data.goals) {
    const { goal } = scoped.find((s) => s.goal.id === goalProposal.goalId)!;
    const milestoneIds = new Map(goal.milestones.map((m) => [m.month, m.id]));
    for (const stage of goalProposal.milestones) {
      const existing = goal.milestones.find((m) => m.month === stage.month);
      if (!existing) {
        const id = randomUUID();
        milestoneIds.set(stage.month, id);
        newMilestones.push({ id, goalId: goal.id, month: stage.month, title: stage.title });
      } else if (existing.title !== stage.title) {
        renames.push(db.milestone.update({ where: { id: existing.id }, data: { title: stage.title } }));
      }
    }
    for (const task of goalProposal.tasks) {
      tasks.push({ milestoneId: milestoneIds.get(monthForWeek(task.week))!, week: task.week, title: task.title });
    }
  }

  const scope = data.goals.length === 1 ? `цели «${data.goals[0].title}»` : "всего плана";
  await archiveCopyOfPlan(plan.id, `Перед корректировкой ${scope} ИИ`);
  await db.$transaction(
    [
      db.task.deleteMany({ where: { doneAt: null, milestone: { goalId: { in: data.goals.map((g) => g.goalId) } } } }),
      db.milestone.createMany({ data: newMilestones }),
      ...renames,
      db.task.createMany({ data: tasks }),
      db.planProposal.delete({ where: { userId } }),
    ],
    { timeout: 20_000 },
  );

  revalidatePath("/", "layout");
  redirect(proposal.goalId ? `/goals/${proposal.goalId}` : "/dashboard");
}

export async function discardProposal(): Promise<void> {
  const userId = await requireUserId();
  await db.planProposal.deleteMany({ where: { userId } });
  revalidatePath("/replan");
}
