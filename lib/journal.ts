import "server-only";
import { toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";

export type JournalEntryView = { date: string; text: string; mood: number | null };

/**
 * The user's journal, newest first. Entries belong to a plan, but the journal is one diary: it
 * shows the entries of every version, and where two versions have an entry for the same day the
 * active plan's wins.
 */
export async function getJournal(userId: string, options: { since?: Date; take?: number } = {}) {
  const entries = await db.journalEntry.findMany({
    where: { plan: { userId, status: { not: "DRAFT" } }, ...(options.since && { date: { gte: options.since } }) },
    orderBy: { date: "desc" },
    take: options.take ? options.take * 2 : undefined,
    select: { date: true, text: true, mood: true, plan: { select: { status: true } } },
  });

  const byDate = new Map<string, JournalEntryView & { active: boolean }>();
  for (const entry of entries) {
    const date = toDateKey(entry.date);
    const active = entry.plan.status === "ACTIVE";
    if (!byDate.has(date) || (active && !byDate.get(date)!.active)) {
      byDate.set(date, { date, text: entry.text, mood: entry.mood, active });
    }
  }
  return [...byDate.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, options.take)
    .map(({ date, text, mood }): JournalEntryView => ({ date, text, mood }));
}
