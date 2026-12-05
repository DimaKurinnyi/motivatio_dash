"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { JOURNAL_MAX_LENGTH } from "@/lib/labels";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

const entrySchema = z.object({
  text: z.string().trim().max(JOURNAL_MAX_LENGTH, `До ${JOURNAL_MAX_LENGTH} символов`),
  mood: z.number().int().min(1).max(5).nullable(),
});

/** Today's entry, one a day: saving again overwrites it; clearing both text and mark removes it. */
export async function saveJournal(text: string, mood: number | null): Promise<{ error?: string }> {
  const userId = await requireUserId();
  const parsed = entrySchema.safeParse({ text, mood });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const plan = await db.plan.findFirst({ where: { userId, status: "ACTIVE" }, select: { id: true } });
  if (!plan) return { error: "Нет активного плана" };
  const date = await getToday();
  const where = { planId_date: { planId: plan.id, date } };

  if (!parsed.data.text && parsed.data.mood === null) {
    await db.journalEntry.deleteMany({ where: { planId: plan.id, date } });
  } else {
    const data = { text: parsed.data.text, mood: parsed.data.mood };
    await db.journalEntry.upsert({ where, update: data, create: { planId: plan.id, date, ...data } });
  }
  revalidatePath("/", "layout");
  return {};
}
