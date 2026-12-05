// Calendar days are stored as UTC midnight (Postgres DATE), so all math here is in UTC.

export const PLAN_DAYS = 182;
export const PLAN_WEEKS = 26;
export const PLAN_MONTHS = 6;

// Which plan weeks belong to which month-stage (4–5 weeks each, 26 in total).
export const MONTH_WEEKS: ReadonlyArray<readonly [number, number]> = [
  [1, 4],
  [5, 9],
  [10, 13],
  [14, 17],
  [18, 22],
  [23, 26],
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function monthForWeek(week: number): number {
  const index = MONTH_WEEKS.findIndex(([from, to]) => week >= from && week <= to);
  return index === -1 ? (week < 1 ? 1 : PLAN_MONTHS) : index + 1;
}

export function firstWeekOfMonth(month: number): number {
  return MONTH_WEEKS[Math.min(Math.max(month, 1), PLAN_MONTHS) - 1][0];
}

export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseDateKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || toDateKey(date) !== key ? null : date;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** The calendar date in the given time zone, as UTC midnight. */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): Date {
  let key: string;
  try {
    key = new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  } catch {
    key = toDateKey(now);
  }
  return parseDateKey(key) ?? parseDateKey(toDateKey(now))!;
}

export type PlanPosition = {
  /** 1..182 */
  day: number;
  /** 1..26 */
  week: number;
  /** 1..6 */
  month: number;
  finished: boolean;
};

export function planPosition(startDate: Date, today: Date): PlanPosition {
  const offset = daysBetween(startDate, today);
  const day = Math.min(Math.max(offset + 1, 1), PLAN_DAYS);
  const week = Math.min(Math.floor((day - 1) / 7) + 1, PLAN_WEEKS);
  return { day, week, month: monthForWeek(week), finished: offset >= PLAN_DAYS };
}

/** First and last calendar day of a plan week. */
export function weekRange(startDate: Date, week: number): [Date, Date] {
  const from = addDays(startDate, (week - 1) * 7);
  return [from, addDays(from, 6)];
}
