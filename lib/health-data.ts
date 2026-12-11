import "server-only";
import { toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import type { HealthDayView } from "@/lib/health";

/** The user's diary days from `from` to `to` inclusive that have a check-in or a workout, oldest first. */
export async function getHealthDays(userId: string, from: Date, to: Date): Promise<HealthDayView[]> {
  const range = { gte: from, lte: to };
  const [days, workouts] = await Promise.all([
    db.healthDay.findMany({
      where: { userId, date: range },
      select: { date: true, caloriesIn: true, steps: true, sleepHours: true, weight: true, energy: true },
    }),
    db.workout.findMany({
      where: { userId, date: range },
      orderBy: { createdAt: "asc" },
      select: { id: true, date: true, type: true, minutes: true, caloriesOut: true },
    }),
  ]);

  const byDate = new Map<string, HealthDayView>();
  const day = (date: string) => {
    if (!byDate.has(date)) {
      byDate.set(date, { date, caloriesIn: null, steps: null, sleepHours: null, weight: null, energy: null, workouts: [] });
    }
    return byDate.get(date)!;
  };
  for (const { date, ...values } of days) Object.assign(day(toDateKey(date)), values);
  for (const { date, ...workout } of workouts) day(toDateKey(date)).workouts.push(workout);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}
