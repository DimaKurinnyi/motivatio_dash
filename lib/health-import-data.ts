import "server-only";
import { syncWeightToGoal } from "@/lib/body-data";
import { addDays, parseDateKey, todayInTimeZone } from "@/lib/dates";
import { db } from "@/lib/db";
import { HEALTH_EDIT_DAYS } from "@/lib/health";
import { ImportError, type ImportedDay } from "@/lib/health-import";

export type ImportResult = { date: string; fields: string[]; workouts: number }[];

/**
 * Saves imported days into the diary. Only the fields that came are written: an import never
 * clears what the user typed, and never touches calories eaten unless it brings them. Workouts
 * are upserted by their import id. A changed weight goes on to the body-weight goal.
 */
export async function saveImport(userId: string, days: ImportedDay[]): Promise<ImportResult> {
  // The server doesn't know the phone's time zone: accept up to the latest "today" anywhere on
  // Earth, and the usual 30 days back from there.
  const latest = todayInTimeZone("Pacific/Kiritimati");
  const earliest = addDays(todayInTimeZone("Etc/GMT+12"), -(HEALTH_EDIT_DAYS - 1));
  for (const day of days) {
    const date = parseDateKey(day.date)!;
    if (date > latest) throw new ImportError(`${day.date}: дата в будущем`);
    if (date < earliest) throw new ImportError(`${day.date}: можно загружать только последние ${HEALTH_EDIT_DAYS} дней`);
  }

  const result: ImportResult = [];
  for (const { date: key, workouts, ...values } of days) {
    const date = parseDateKey(key)!;
    const fields = Object.keys(values);
    const before = await db.healthDay.findUnique({ where: { userId_date: { userId, date } }, select: { weight: true } });
    if (fields.length > 0) {
      await db.healthDay.upsert({
        where: { userId_date: { userId, date } },
        update: values,
        create: { userId, date, ...values },
      });
    }
    if (values.weight !== undefined && values.weight !== (before?.weight ?? null)) {
      await syncWeightToGoal(userId, date, values.weight);
    }
    for (const workout of workouts ?? []) {
      const data = { date, type: workout.type, minutes: workout.minutes, caloriesOut: workout.caloriesOut, source: "apple-health" };
      await db.workout.upsert({
        where: { userId_externalId: { userId, externalId: workout.externalId } },
        update: data,
        create: { userId, externalId: workout.externalId, ...data },
      });
    }
    result.push({ date: key, fields, workouts: workouts?.length ?? 0 });
  }
  return result;
}
