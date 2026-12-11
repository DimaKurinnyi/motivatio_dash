"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACTIVITY_LEVELS, type ActivityLevel, type Sex } from "@/lib/body";
import { syncWeightToGoal } from "@/lib/body-data";
import { db } from "@/lib/db";
import { createImportToken } from "@/lib/import-token";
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

  const before = await db.healthDay.findUnique({ where: { userId_date: { userId, date } }, select: { weight: true } });
  if (isEmpty(parsed.data)) {
    // Clear the check-in; the row goes only if nothing imported is left on it.
    await db.healthDay.updateMany({ where: { userId, date }, data: parsed.data });
    await db.healthDay.deleteMany({ where: { userId, date, activeCalories: null } });
  } else {
    await db.healthDay.upsert({
      where: { userId_date: { userId, date } },
      update: parsed.data,
      create: { userId, date, ...parsed.data },
    });
  }
  // Only a changed weight goes to the goal, so saving calories doesn't touch weigh-ins made there.
  if ((before?.weight ?? null) !== parsed.data.weight) await syncWeightToGoal(userId, date, parsed.data.weight);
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

const profileSchema = z.object({
  heightCm: z.number().int("Рост — целое число, см").min(120, "Рост от 120 см").max(230, "Рост до 230 см"),
  birthYear: z.number().int("Год рождения — 4 цифры").min(1920, "Проверь год рождения").max(2020, "Проверь год рождения"),
  sex: z.enum(["MALE", "FEMALE"], "Укажи пол"),
  activity: z.enum(ACTIVITY_LEVELS, "Выбери активность"),
});

/** Height, birth year, sex and everyday activity: what the calorie target needs besides weight. */
export async function saveHealthProfile(profile: {
  heightCm: number;
  birthYear: number;
  sex: Sex | null;
  activity: ActivityLevel | null;
}): Promise<ActionResult> {
  const userId = await requireUserId();
  const parsed = profileSchema.safeParse(profile);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.healthProfile.upsert({ where: { userId }, update: parsed.data, create: { userId, ...parsed.data } });
  return done();
}

/** Marks one of the active plan's kg goals as the body-weight goal, or none of them (`null`). */
export async function setBodyGoal(goalId: string | null): Promise<ActionResult> {
  const userId = await requireUserId();
  const goals = await db.goal.findMany({
    where: { plan: { userId, status: "ACTIVE" }, type: "METRIC" },
    select: { id: true },
  });
  if (goalId !== null && !goals.some((g) => g.id === goalId)) return { error: "Цель не найдена — обнови страницу" };
  await db.$transaction(
    goals.map((g) => db.goal.update({ where: { id: g.id }, data: { bodyWeight: g.id === goalId } })),
  );
  return done();
}

/** A new import key for the iPhone Shortcut; returned once, the old key stops working. */
export async function createImportKey(): Promise<{ token?: string; error?: string }> {
  const userId = await requireUserId();
  const token = await createImportToken(userId);
  revalidatePath("/health");
  return { token };
}

export async function revokeImportKey(): Promise<ActionResult> {
  const userId = await requireUserId();
  await db.importToken.deleteMany({ where: { userId } });
  revalidatePath("/health");
  return {};
}
