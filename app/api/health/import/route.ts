import { revalidatePath } from "next/cache";
import { todayInTimeZone, toDateKey } from "@/lib/dates";
import { ImportError, parseImport } from "@/lib/health-import";
import { saveImport } from "@/lib/health-import-data";
import { userForRequest } from "@/lib/import-token";

// Health data from an iPhone Shortcut (Apple Health → here), authorized by the user's import key.
// Errors come back as `{ error }` in Russian: the Shortcut shows them to the user as they are.
export async function POST(request: Request) {
  const userId = await userForRequest(request);
  if (!userId) {
    return Response.json(
      { error: "Нет ключа или ключ неверный: создай новый на странице «Здоровье» и вставь в команду" },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Тело запроса — не JSON" }, { status: 400 });
  }

  try {
    // No date in the request means today, in the app's default time zone (the phone's is unknown here).
    const today = toDateKey(todayInTimeZone(process.env.DEFAULT_TZ || "UTC"));
    const saved = await saveImport(userId, parseImport(body, today));
    revalidatePath("/", "layout");
    const summary = saved
      .map((d) => `${d.date}: ${[...d.fields, ...(d.workouts ? [`тренировок ${d.workouts}`] : [])].join(", ") || "нечего сохранять"}`)
      .join("; ");
    return Response.json({ ok: true, message: `Сохранено — ${summary}`, saved });
  } catch (error) {
    if (error instanceof ImportError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
