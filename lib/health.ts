import { z } from "zod";
import { addDays, parseDateKey, toDateKey } from "@/lib/dates";
import { WORKOUT_TYPES } from "@/lib/labels";

// The health diary: one check-in a day plus any number of workouts. Plain data and pure
// functions, shared by the server actions, the loaders and the client forms.

export type WorkoutType = (typeof WORKOUT_TYPES)[number];

export type WorkoutView = {
  id: string;
  type: WorkoutType;
  minutes: number;
  caloriesOut: number | null;
  /** Came from Apple Health rather than typed in. */
  imported: boolean;
};

export type HealthValues = {
  /** Calories eaten, kcal. */
  caloriesIn: number | null;
  steps: number | null;
  sleepHours: number | null;
  /** kg */
  weight: number | null;
  /** 1..5 */
  energy: number | null;
};

export type HealthDayView = HealthValues & {
  date: string;
  /** Calories burned by moving, imported from Apple Health; not part of the check-in form. */
  activeCalories: number | null;
  workouts: WorkoutView[];
};

/** How many days back the diary can be filled in or corrected, today included. */
export const HEALTH_EDIT_DAYS = 30;

const optional = (schema: z.ZodNumber) => schema.nullable();

export const healthValuesSchema = z.object({
  caloriesIn: optional(z.number().int("Калории — целое число").min(0, "Калории не меньше 0").max(15000, "Калорий слишком много")),
  steps: optional(z.number().int("Шаги — целое число").min(0, "Шагов не меньше 0").max(150000, "Шагов слишком много")),
  sleepHours: optional(z.number().min(0, "Сон не меньше 0 часов").max(24, "Сон не больше 24 часов")),
  weight: optional(z.number().min(20, "Вес от 20 кг").max(400, "Вес до 400 кг")),
  energy: optional(z.number().int().min(1).max(5)),
});

export const workoutSchema = z.object({
  type: z.enum(WORKOUT_TYPES),
  minutes: z.number().int("Минуты — целое число").min(1, "Хотя бы 1 минута").max(1440, "Не больше суток"),
  caloriesOut: optional(z.number().int("Калории — целое число").min(0, "Калории не меньше 0").max(10000, "Калорий слишком много")),
});

export const EMPTY_VALUES: HealthValues = { caloriesIn: null, steps: null, sleepHours: null, weight: null, energy: null };

const VALUE_KEYS = Object.keys(EMPTY_VALUES) as (keyof HealthValues)[];

/** True when none of the check-in values is set; other fields (a day's date, workouts) don't count. */
export function isEmpty(values: HealthValues): boolean {
  return VALUE_KEYS.every((key) => values[key] === null);
}

/** Any check-in value, imported activity or workout. */
export function hasData(day: HealthDayView): boolean {
  return !isEmpty(day) || day.activeCalories !== null || day.workouts.length > 0;
}

/** A key that changes when any check-in value does, to reset a form showing them. */
export function formKey(values: HealthValues | undefined): string {
  return values ? VALUE_KEYS.map((key) => values[key] ?? "").join("|") : "";
}

/**
 * A day the diary may change: a valid date from `HEALTH_EDIT_DAYS - 1` days ago up to today.
 * Returns the date as UTC midnight, or null.
 */
export function editableDate(dateKey: string, today: Date): Date | null {
  const date = parseDateKey(dateKey);
  if (!date || date > today || date < addDays(today, -(HEALTH_EDIT_DAYS - 1))) return null;
  return date;
}

/** One entry per calendar day from `from` to `to`, oldest first; days without data are empty. */
export function fillDays(days: HealthDayView[], from: Date, to: Date): HealthDayView[] {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const result: HealthDayView[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const key = toDateKey(date);
    result.push(byDate.get(key) ?? { date: key, ...EMPTY_VALUES, activeCalories: null, workouts: [] });
  }
  return result;
}

export type HealthSummary = {
  /** Averages over the days that have the value; null when none has. */
  caloriesIn: number | null;
  steps: number | null;
  sleepHours: number | null;
  energy: number | null;
  workouts: number;
  workoutMinutes: number;
  caloriesOut: number;
  /** The latest weight in the range, or null. */
  weight: { value: number; date: string } | null;
  /** Days with any value or workout. */
  loggedDays: number;
};

export function summarize(days: HealthDayView[]): HealthSummary {
  const average = (pick: (day: HealthDayView) => number | null) => {
    const values = days.map(pick).filter((v): v is number => v !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const workouts = days.flatMap((day) => day.workouts);
  const weighed = days.filter((day) => day.weight !== null).sort((a, b) => b.date.localeCompare(a.date))[0];
  return {
    caloriesIn: average((d) => d.caloriesIn),
    steps: average((d) => d.steps),
    sleepHours: average((d) => d.sleepHours),
    energy: average((d) => d.energy),
    workouts: workouts.length,
    workoutMinutes: workouts.reduce((sum, w) => sum + w.minutes, 0),
    caloriesOut: workouts.reduce((sum, w) => sum + (w.caloriesOut ?? 0), 0),
    weight: weighed ? { value: weighed.weight!, date: weighed.date } : null,
    loggedDays: days.filter(hasData).length,
  };
}

/** "6,5" / "6.5" / "" → 6.5 / null; NaN for anything else, which the schema then rejects. */
export function parseNumberInput(text: string): number | null {
  const trimmed = text.trim().replace(/\s/g, "").replace(",", ".");
  if (trimmed === "") return null;
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}
