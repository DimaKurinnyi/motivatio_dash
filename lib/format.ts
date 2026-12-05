const numberFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

const weekdayDateFormat = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDateFormat = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" });

/** "4 декабря" from a YYYY-MM-DD key. */
export function formatDateKey(dateKey: string): string {
  return dateFormat.format(Date.parse(`${dateKey}T00:00:00Z`));
}

/** "четверг, 4 декабря" from a YYYY-MM-DD key. */
export function formatWeekdayDateKey(dateKey: string): string {
  return weekdayDateFormat.format(Date.parse(`${dateKey}T00:00:00Z`));
}

/** "4 дек." from a YYYY-MM-DD key. */
export function formatShortDateKey(dateKey: string): string {
  return shortDateFormat.format(Date.parse(`${dateKey}T00:00:00Z`));
}

/** Russian plural: plural(3, ["задача", "задачи", "задач"]) → "задачи". */
export function plural(n: number, [one, few, many]: [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
