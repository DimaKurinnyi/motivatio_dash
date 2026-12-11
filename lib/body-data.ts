import "server-only";
import { ageFrom, bodyGoalKind, calorieTarget, isBodyWeightGoal, mergeWeighIns, MIN_AGE, weightTrend, type BodyGoalKind, type CalorieTarget } from "@/lib/body";
import { addDays, daysBetween, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { healthValuesSchema } from "@/lib/health";
import type { Prisma } from "@/generated/prisma/client";

const goalSelect = {
  id: true,
  type: true,
  title: true,
  metricUnit: true,
  metricStart: true,
  metricTarget: true,
  bodyWeight: true,
} as const;

/** The active plan's body-weight goal, if it has one (the first, should there be several). */
export async function findBodyGoal(userId: string, client: Prisma.TransactionClient = db) {
  const plan = await client.plan.findFirst({
    where: { userId, status: "ACTIVE" },
    select: { startDate: true, endDate: true, goals: { orderBy: { order: "asc" }, select: goalSelect } },
  });
  const goal = plan?.goals.find(isBodyWeightGoal);
  return plan && goal ? { goal, planStart: plan.startDate, planEnd: plan.endDate } : null;
}

/** The active plan's kg goals the user can mark as the body-weight one. */
export async function weightGoalChoices(userId: string) {
  const plan = await db.plan.findFirst({
    where: { userId, status: "ACTIVE" },
    select: { goals: { where: { type: "METRIC" }, orderBy: { order: "asc" }, select: goalSelect } },
  });
  return (plan?.goals ?? [])
    .filter((g) => g.metricStart !== null && g.metricTarget !== null)
    .map((g) => ({ id: g.id, title: g.title, unit: g.metricUnit ?? "", selected: isBodyWeightGoal(g) }));
}

export type CalorieView = {
  goal: { id: string; title: string; kind: BodyGoalKind; target: number };
  /** null until the user fills in the profile, or when they are under 18. */
  plan: CalorieTarget | null;
  missing: "profile" | "weight" | "age" | null;
  weight: { trend: number; weekAgo: number | null } | null;
  today: { eaten: number | null; burned: number };
};

/**
 * Today's calorie budget for a body-weight goal: the target from the profile and the weight
 * trend, what was eaten (diary) and burned (workouts). null without such a goal.
 */
export async function getCalories(userId: string, today: Date): Promise<CalorieView | null> {
  const body = await findBodyGoal(userId);
  if (!body) return null;
  const kind = bodyGoalKind(body.goal);
  if (!kind) return null;

  const [profile, weighIns, goalLogs, day, workouts] = await Promise.all([
    db.healthProfile.findUnique({ where: { userId } }),
    db.healthDay.findMany({
      where: { userId, weight: { not: null }, date: { gte: addDays(today, -60), lte: today } },
      select: { date: true, weight: true },
    }),
    db.metricLog.findMany({
      where: { goalId: body.goal.id, date: { gte: addDays(today, -60), lte: today } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      select: { date: true, value: true },
    }),
    db.healthDay.findUnique({ where: { userId_date: { userId, date: today } }, select: { caloriesIn: true } }),
    db.workout.findMany({ where: { userId, date: today }, select: { caloriesOut: true } }),
  ]);

  const logs = mergeWeighIns(
    goalLogs.map((l) => ({ date: toDateKey(l.date), value: l.value })),
    weighIns.map((w) => ({ date: toDateKey(w.date), value: w.weight! })),
  );
  const trend = weightTrend(logs);
  const latest = logs.at(-1)?.date;
  const before = latest ? logs.filter((l) => l.date <= toDateKey(addDays(new Date(`${latest}T00:00:00Z`), -7))) : [];
  const weight = trend === null ? null : { trend, weekAgo: weightTrend(before) };

  const todayKey = toDateKey(today);
  const age = profile ? ageFrom(profile.birthYear, todayKey) : null;
  const missing = !profile ? "profile" : age! < MIN_AGE ? "age" : !weight ? "weight" : null;
  const plan =
    profile && weight && missing === null
      ? calorieTarget({
          kind,
          sex: profile.sex,
          age: age!,
          heightCm: profile.heightCm,
          activity: profile.activity,
          weight: weight.trend,
          target: body.goal.metricTarget!,
          weeksLeft: Math.max(daysBetween(today, body.planEnd) / 7, 0),
        })
      : null;

  return {
    goal: { id: body.goal.id, title: body.goal.title, kind, target: body.goal.metricTarget! },
    plan,
    missing,
    weight,
    today: { eaten: day?.caloriesIn ?? null, burned: workouts.reduce((sum, w) => sum + (w.caloriesOut ?? 0), 0) },
  };
}

/**
 * Diary → goal: the day's weight becomes the body goal's only entry for that day, or clears the
 * day's entries when the weight was removed. Days before the plan started stay diary-only.
 */
export async function syncWeightToGoal(userId: string, date: Date, weight: number | null) {
  const body = await findBodyGoal(userId);
  if (!body || date < body.planStart) return;
  const goalId = body.goal.id;
  await db.$transaction([
    db.metricLog.deleteMany({ where: { goalId, date } }),
    ...(weight === null ? [] : [db.metricLog.create({ data: { goalId, date, value: weight } })]),
  ]);
}

/** Goal → diary: after the body goal's entries for a day changed, the diary keeps the latest of them. */
export async function syncGoalToDiary(userId: string, goalId: string, date: Date) {
  const body = await findBodyGoal(userId);
  if (!body || body.goal.id !== goalId) return;
  const latest = await db.metricLog.findFirst({ where: { goalId, date }, orderBy: { id: "desc" }, select: { value: true } });
  if (latest && !healthValuesSchema.shape.weight.safeParse(latest.value).success) return;
  if (latest) {
    await db.healthDay.upsert({
      where: { userId_date: { userId, date } },
      update: { weight: latest.value },
      create: { userId, date, weight: latest.value },
    });
    return;
  }
  await db.healthDay.updateMany({ where: { userId, date }, data: { weight: null } });
  // A day left with no value at all goes, as it would when cleared in the diary.
  await db.healthDay.deleteMany({
    where: { userId, date, caloriesIn: null, steps: null, sleepHours: null, weight: null, energy: null, activeCalories: null },
  });
}
