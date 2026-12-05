import "server-only";
import { cookies } from "next/headers";
import { todayInTimeZone } from "@/lib/dates";
import { TZ_COOKIE } from "@/lib/timezone";

export async function getTimeZone(): Promise<string> {
  const tz = (await cookies()).get(TZ_COOKIE)?.value;
  if (tz && isValidTimeZone(tz)) return tz;
  return process.env.DEFAULT_TZ || "UTC";
}

/** Today's calendar date in the user's time zone, as UTC midnight. */
export async function getToday(): Promise<Date> {
  return todayInTimeZone(await getTimeZone());
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
