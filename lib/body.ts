// Body-weight goals and the daily calorie target. Pure functions: no database, no clock.

export type BodyGoalKind = "LOSE" | "GAIN";
export type Sex = "MALE" | "FEMALE";
export type ActivityLevel = "SEDENTARY" | "LIGHT" | "MODERATE" | "ACTIVE";

export const ACTIVITY_LEVELS: ActivityLevel[] = ["SEDENTARY", "LIGHT", "MODERATE", "ACTIVE"];

/** Everyday activity, workouts aside: those come from the diary day by day. */
export const ACTIVITY_LABEL: Record<ActivityLevel, string> = {
  SEDENTARY: "Сидячая работа, мало хожу",
  LIGHT: "Немного хожу в течение дня",
  MODERATE: "Много на ногах",
  ACTIVE: "Физическая работа",
};

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
};

/** About this many kcal per kilogram of body weight lost or gained. */
const KCAL_PER_KG = 7700;
/** Safe weekly pace, as a share of body weight. */
const MAX_LOSS_RATE = 0.01;
const MAX_GAIN_RATE = 0.005;
/** Never suggest eating less than this, whatever the numbers say. */
const MIN_KCAL: Record<Sex, number> = { MALE: 1500, FEMALE: 1200 };
export const MIN_AGE = 18;

type GoalLike = {
  type: string;
  title: string;
  metricUnit: string | null;
  metricStart: number | null;
  metricTarget: number | null;
  bodyWeight: boolean | null;
};

const KG_UNITS = new Set(["кг", "kg", "килограмм", "килограммов"]);
const BODY_WORDS = /вес|похуд|сброс|скин|худе|масс|набра|набор|толст|постро/i;
const LIFT_WORDS = /жим|присед|станов|тяг|штанг|гантел|подтяг|рабоч/i;

/** True when the goal is about body weight: set by the user, or guessed from a kg metric and its title. */
export function isBodyWeightGoal(goal: GoalLike): boolean {
  if (goal.type !== "METRIC" || goal.metricStart === null || goal.metricTarget === null) return false;
  if (goal.bodyWeight !== null) return goal.bodyWeight;
  const unit = (goal.metricUnit ?? "").trim().toLowerCase().replace(/\.$/, "");
  return KG_UNITS.has(unit) && BODY_WORDS.test(goal.title) && !LIFT_WORDS.test(goal.title);
}

/** Lose or gain, from where the goal starts and ends; null for a goal that isn't about body weight or keeps it. */
export function bodyGoalKind(goal: GoalLike): BodyGoalKind | null {
  if (!isBodyWeightGoal(goal)) return null;
  if (goal.metricTarget! < goal.metricStart!) return "LOSE";
  if (goal.metricTarget! > goal.metricStart!) return "GAIN";
  return null;
}

/**
 * The weight trend: the average of the weigh-ins over the 7 days ending on the latest one. A
 * single weigh-in swings by a kilo with water and salt; the average moves only with real change.
 */
export function weightTrend(logs: { date: string; value: number }[]): number | null {
  const days = byDay(logs);
  if (days.length === 0) return null;
  const latest = days.at(-1)!.date;
  const from = shiftDateKey(latest, -6);
  const recent = days.filter((day) => day.date >= from);
  return recent.reduce((sum, day) => sum + day.value, 0) / recent.length;
}

/**
 * All the weigh-ins we know of, one per day: the body goal's entries, with the diary's weight
 * winning where both have the day (the diary keeps the latest of the goal's entries anyway, and
 * also has the days before the goal was linked). Oldest first.
 */
export function mergeWeighIns(
  goalLogs: { date: string; value: number }[],
  diary: { date: string; value: number }[],
): { date: string; value: number }[] {
  return byDay([...goalLogs, ...diary]);
}

/** One entry per day, the last one given for it; oldest first. */
function byDay(logs: { date: string; value: number }[]): { date: string; value: number }[] {
  const map = new Map<string, number>();
  for (const log of logs) map.set(log.date, log.value);
  return [...map].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

export type CalorieInput = {
  kind: BodyGoalKind;
  sex: Sex;
  age: number;
  heightCm: number;
  activity: ActivityLevel;
  /** Current weight (the trend), kg. */
  weight: number;
  /** Goal weight, kg. */
  target: number;
  /** Weeks left until the end of the plan. */
  weeksLeft: number;
};

export type CalorieTarget = {
  /** Basal metabolic rate, Mifflin–St Jeor. */
  bmr: number;
  /** Daily energy use with everyday activity, workouts not included. */
  maintenance: number;
  /** kcal a day to eat, before workouts. */
  target: number;
  /** The pace the goal needs to be met in time, kg a week (always positive). */
  neededRate: number;
  /** The pace the target gives, kg a week (always positive; 0 when the goal is reached). */
  plannedRate: number;
  /** The goal needs a faster pace than is safe, so the target follows the safe one. */
  tooFast: boolean;
  reached: boolean;
  /** Protein, grams a day: [from, to]. */
  protein: [number, number];
};

/**
 * A daily calorie target toward the goal weight: maintenance minus a deficit (or plus a surplus)
 * just big enough to reach the goal by the end of the plan, capped at a safe weekly pace, and
 * never under a floor. Rounded to 10 kcal.
 */
export function calorieTarget(input: CalorieInput): CalorieTarget {
  const { kind, sex, age, heightCm, activity, weight, target, weeksLeft } = input;
  const bmr = 10 * weight + 6.25 * heightCm - 5 * age + (sex === "MALE" ? 5 : -161);
  const maintenance = bmr * ACTIVITY_FACTOR[activity];
  const toGo = kind === "LOSE" ? weight - target : target - weight;
  const reached = toGo <= 0;
  const neededRate = reached ? 0 : toGo / Math.max(weeksLeft, 1);
  const maxRate = weight * (kind === "LOSE" ? MAX_LOSS_RATE : MAX_GAIN_RATE);
  let rate = Math.min(neededRate, maxRate);

  let kcal: number;
  if (reached) {
    kcal = maintenance;
  } else if (kind === "LOSE") {
    const floor = Math.max(MIN_KCAL[sex], bmr);
    kcal = Math.max(maintenance - (rate * KCAL_PER_KG) / 7, Math.min(floor, maintenance));
    rate = ((maintenance - kcal) * 7) / KCAL_PER_KG;
  } else {
    kcal = maintenance + (rate * KCAL_PER_KG) / 7;
  }

  return {
    bmr: round10(bmr),
    maintenance: round10(maintenance),
    target: round10(kcal),
    neededRate,
    plannedRate: Math.max(rate, 0),
    tooFast: !reached && rate + 1e-9 < neededRate,
    reached,
    protein: [Math.round(weight * 1.6), Math.round(weight * 2)],
  };
}

export function ageFrom(birthYear: number, today: string): number {
  return Number(today.slice(0, 4)) - birthYear;
}

function round10(value: number): number {
  return Math.round(value / 10) * 10;
}

function shiftDateKey(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
