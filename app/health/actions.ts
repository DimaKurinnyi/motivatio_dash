"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { editableDate, healthValuesSchema, isEmpty, workoutSchema, type HealthValues, type WorkoutType } from "@/lib/health";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

type ActionResult = { error?: string };

const BAD_DATE: ActionResult = { error: "Можно отмечать только последние 30 дней" };

function done(): ActionResult {
  revalidatePath("/", "layout");
  return {};
}

/** The day's check-in: saving again overwrites it; clearing every field removes it. */
export async function saveHealthDay(dateKey: string, values: HealthValues): Promise<ActionResult> {
  const userId = await requireUserId();
  const date = editableDate(dateKey, await getToday());
  if (!date) return BAD_DATE;
  const parsed = healthValuesSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (isEmpty(parsed.data)) {
    await db.healthDay.deleteMany({ where: { userId, date } });
  } else {
    await db.healthDay.upsert({
      where: { userId_date: { userId, date } },
      update: parsed.data,
      create: { userId, date, ...parsed.data },
    });
  }
  return done();
}

export async function addWorkout(
  dateKey: string,
  workout: { type: WorkoutType; minutes: number; caloriesOut: number | null },
): Promise<ActionResult> {
  const userId = await requireUserId();
  const date = editableDate(dateKey, await getToday());
  if (!date) return BAD_DATE;
  const parsed = workoutSchema.safeParse(workout);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  await db.workout.create({ data: { userId, date, ...parsed.data } });
  return done();
}

export async function deleteWorkout(workoutId: string): Promise<ActionResult> {
  const userId = await requireUserId();
  const { count } = await db.workout.deleteMany({ where: { id: workoutId, userId } });
  if (count === 0) return { error: "Тренировка не найдена" };
  return done();
}
