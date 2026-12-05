import { Suspense } from "react";
import { redirect } from "next/navigation";
import { JournalForm } from "@/components/journal/journal-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toDateKey } from "@/lib/dates";
import { formatWeekdayDateKey } from "@/lib/format";
import { getJournal } from "@/lib/journal";
import { MOOD_LABELS } from "@/lib/labels";
import { hasActivePlan } from "@/lib/plan";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

export default function JournalPage() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Журнал</h1>
      <p className="mb-6 text-muted-foreground">Одна запись в день: пара строк о том, как прошёл день.</p>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Journal />
      </Suspense>
    </>
  );
}

async function Journal() {
  const userId = await requireUserId();
  const [active, entries, today] = await Promise.all([
    hasActivePlan(userId),
    getJournal(userId, { take: 400 }),
    getToday(),
  ]);
  if (!active) redirect("/onboarding");
  const todayKey = toDateKey(today);
  const todayEntry = entries.find((e) => e.date === todayKey);
  const past = entries.filter((e) => e.date !== todayKey);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="first-letter:uppercase">Сегодня, {formatWeekdayDateKey(todayKey)}</CardTitle>
        </CardHeader>
        <CardContent>
          <JournalForm text={todayEntry?.text ?? ""} mood={todayEntry?.mood ?? null} />
        </CardContent>
      </Card>

      {past.length === 0 ? (
        <p className="text-sm text-muted-foreground">Прошлых записей пока нет.</p>
      ) : (
        <ol className="flex flex-col gap-3" aria-label="Прошлые записи">
          {past.map((entry) => (
            <li key={entry.date} className="rounded-xl bg-card p-4 ring-1 ring-foreground/8">
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-medium first-letter:uppercase">{formatWeekdayDateKey(entry.date)}</span>
                {entry.mood && (
                  <span className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground tabular-nums">{entry.mood}/5</span> ·{" "}
                    {MOOD_LABELS[entry.mood - 1]}
                  </span>
                )}
              </p>
              {entry.text && <p className="mt-1.5 text-sm whitespace-pre-line">{entry.text}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
