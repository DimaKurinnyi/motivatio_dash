import { parseDateKey } from "@/lib/dates";
import type { WorkoutType } from "@/lib/health";

// What an iPhone Shortcut sends from Apple Health, read leniently: a Shortcut builds JSON from
// Health samples, and depending on how it was put together numbers arrive as numbers or as
// localized text ("9 400", "7,2 ч"). Pure: parsing only, the route saves the result.

export type ImportedWorkout = {
  type: WorkoutType;
  minutes: number;
  caloriesOut: number | null;
  /** Stable across imports of the same workout, so re-running the Shortcut doesn't duplicate it. */
  externalId: string;
};

export type ImportedDay = {
  date: string;
  steps?: number;
  activeCalories?: number;
  caloriesIn?: number;
  sleepHours?: number;
  weight?: number;
  workouts?: ImportedWorkout[];
};

export class ImportError extends Error {}

const MAX_DAYS = 31;

/**
 * `{ date, steps, ... }` for one day, or `{ days: [...] }` for several. Without a date the day is
 * `today`: a Shortcut run in the evening then needs no date-formatting step.
 */
export function parseImport(body: unknown, today: string): ImportedDay[] {
  if (!isObject(body)) throw new ImportError("Ожидается JSON-объект");
  const raw = Array.isArray(body.days) ? body.days : [body];
  if (raw.length === 0) throw new ImportError("Нет ни одного дня");
  if (raw.length > MAX_DAYS) throw new ImportError(`Не больше ${MAX_DAYS} дней за раз`);
  return raw.map((day, i) => parseDay(day, today, raw.length > 1 ? `День ${i + 1}: ` : ""));
}

function parseDay(raw: unknown, today: string, where: string): ImportedDay {
  if (!isObject(raw)) throw new ImportError(`${where}ожидается объект`);
  const date = raw.date === undefined || raw.date === null || raw.date === "" ? today : parseDate(raw.date);
  if (!date) throw new ImportError(`${where}нужна дата в виде ГГГГ-ММ-ДД, пришло: ${short(raw.date)}`);

  const day: ImportedDay = { date };
  const field = (name: string, value: unknown, min: number, max: number, integer: boolean) => {
    if (value === undefined || value === null || value === "") return undefined;
    const number = toNumber(value);
    if (number === null) throw new ImportError(`${where}${name}: не число (${short(value)})`);
    const result = integer ? Math.round(number) : Math.round(number * 10) / 10;
    if (result < min || result > max) throw new ImportError(`${where}${name}: ${result} вне диапазона ${min}–${max}`);
    return result;
  };

  day.steps = field("steps", raw.steps, 0, 150000, true);
  day.activeCalories = field("activeCalories", raw.activeCalories, 0, 10000, true);
  day.caloriesIn = field("caloriesIn", raw.caloriesIn, 0, 15000, true);
  day.weight = field("weight", raw.weight, 20, 400, false);

  const hours = field("sleepHours", raw.sleepHours, 0, 24, false);
  const minutes = field("sleepMinutes", raw.sleepMinutes, 0, 1440, false);
  const seconds = field("sleepSeconds", raw.sleepSeconds, 0, 86400, false);
  day.sleepHours =
    hours ?? (minutes !== undefined ? round1(minutes / 60) : seconds !== undefined ? round1(seconds / 3600) : undefined);

  if (raw.workouts !== undefined && raw.workouts !== null) {
    if (!Array.isArray(raw.workouts)) throw new ImportError(`${where}workouts должен быть списком`);
    day.workouts = raw.workouts.map((w, i) => parseWorkout(w, date, `${where}тренировка ${i + 1}: `));
  }

  for (const key of Object.keys(day) as (keyof ImportedDay)[]) if (day[key] === undefined) delete day[key];
  return day;
}

function parseWorkout(raw: unknown, date: string, where: string): ImportedWorkout {
  if (!isObject(raw)) throw new ImportError(`${where}ожидается объект`);
  const type = workoutType(String(raw.type ?? raw.name ?? ""));
  const minutesRaw = raw.minutes ?? raw.duration;
  let minutes = minutesRaw === undefined || minutesRaw === null ? null : toNumber(minutesRaw);
  if (minutes === null && raw.durationSeconds !== undefined) {
    const seconds = toNumber(raw.durationSeconds);
    minutes = seconds === null ? null : seconds / 60;
  }
  if (minutes === null) throw new ImportError(`${where}нужна длительность в минутах (minutes)`);
  minutes = Math.round(minutes);
  if (minutes < 1 || minutes > 1440) throw new ImportError(`${where}длительность ${minutes} мин вне диапазона 1–1440`);

  const calories = raw.calories ?? raw.caloriesOut;
  const caloriesOut = calories === undefined || calories === null || calories === "" ? null : toNumber(calories);
  if (caloriesOut !== null && (caloriesOut < 0 || caloriesOut > 10000)) throw new ImportError(`${where}калории вне диапазона 0–10000`);

  const id = raw.id ?? raw.uuid;
  const start = raw.start ?? raw.startDate ?? "";
  const externalId =
    typeof id === "string" && id.trim() ? `ah:${id.trim()}` : `ah:${date}|${String(start).trim()}|${type}|${minutes}`;
  return { type, minutes, caloriesOut: caloriesOut === null ? null : Math.round(caloriesOut), externalId: externalId.slice(0, 200) };
}

/** Apple Health workout names, in English or Russian, onto the diary's kinds. */
export function workoutType(name: string): WorkoutType {
  const n = name.toLowerCase();
  if (/run|бег/.test(n)) return "RUN";
  if (/walk|hik|ходьб|прогул|поход/.test(n)) return "WALK";
  if (/cycl|bik|вело/.test(n)) return "CYCLING";
  if (/swim|плав/.test(n)) return "SWIM";
  if (/yoga|pilates|stretch|flexib|йог|пилат|растяж|гибк/.test(n)) return "YOGA";
  if (/strength|weight|functional|core|силов|функц|кор/.test(n)) return "STRENGTH";
  return "OTHER";
}

/** 9400, "9400", "9 400 шагов", "7,2 ч" → a number; null when there is none. */
export function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const compact = value.replace(/(\d)[\s  ](?=\d)/g, "$1");
  const match = compact.match(/-?\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : null;
}

/** "2026-12-11", "11.12.2026", or the date part of "2026-12-11T22:00:00+01:00" (the phone's own day). */
function parseDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  // "12.12.2026": how a Russian-locale iPhone writes a date inserted as is.
  const ru = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  const key = ru ? `${ru[3]}-${ru[2].padStart(2, "0")}-${ru[1].padStart(2, "0")}` : text.slice(0, 10);
  return parseDateKey(key) ? key : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function short(value: unknown): string {
  const text = value === undefined ? "ничего" : JSON.stringify(value);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
