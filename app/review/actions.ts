"use server";

import { revalidatePath } from "next/cache";
import { planPosition, PLAN_WEEKS } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

/** Moves every undone task of a week (this one or the last) to the week after it. */
export async function moveUndoneToNextWeek(week: number): Promise<{ error?: string; moved?: number }> {
  const userId = await requireUserId();
  const plan = await db.plan.findFirst({ where: { userId, status: "ACTIVE" }, select: { id: true, startDate: true } });
  if (!plan) return { error: "Нет активного плана" };
  const position = planPosition(plan.startDate, await getToday());
  if (!Number.isInteger(week) || week >= PLAN_WEEKS || week < position.week - 1 || week > position.week) {
    return { error: "Эту неделю уже не перенести" };
  }

  const undone = { week, doneAt: null, milestone: { goal: { planId: plan.id } } };
  // The first planned week is kept for "moved" in the review; tasks moved before keep theirs.
  const [first, again] = await db.$transaction([
    db.task.updateMany({ where: { ...undone, plannedWeek: null }, data: { week: week + 1, plannedWeek: week } }),
    db.task.updateMany({ where: undone, data: { week: week + 1 } }),
  ]);
  revalidatePath("/", "layout");
  return { moved: first.count + again.count };
}
