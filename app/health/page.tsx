import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CalorieCard } from "@/components/health/calorie-card";
import { HealthChart } from "@/components/health/health-chart";
import { HealthDayForm } from "@/components/health/health-day-form";
import { HealthProfileForm } from "@/components/health/health-profile-form";
import { IphoneImport } from "@/components/health/iphone-import";
import { HealthSummaryTiles } from "@/components/health/health-summary";
import { WorkoutList } from "@/components/health/workout-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCalories, weightGoalChoices } from "@/lib/body-data";
import { addDays, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatNumber, formatWeekdayDateKey } from "@/lib/format";
import { EMPTY_VALUES, editableDate, formKey, fillDays, HEALTH_EDIT_DAYS, hasData, summarize, type HealthDayView } from "@/lib/health";
import { getHealthDays } from "@/lib/health-data";
import { ENERGY_LABELS, WORKOUT_TYPE_LABEL } from "@/lib/labels";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

const CHART_DAYS = 30;

export default function HealthPage({ searchParams }: PageProps<"/health">) {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Здоровье</h1>
      <p className="mb-6 text-muted-foreground">
        Еда, движение, сон и самочувствие — раз в день, за полминуты. Заполняй только то, что знаешь.
      </p>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Health searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Health({ searchParams }: Pick<PageProps<"/health">, "searchParams">) {
  const userId = await requireUserId();
  const [today, params] = await Promise.all([getToday(), searchParams]);
  const requested = typeof params.date === "string" ? editableDate(params.date, today) : null;
  const date = requested ?? today;
  const dateKey = toDateKey(date);
  const todayKey = toDateKey(today);

  const from = addDays(today, -(CHART_DAYS - 1));
  const [stored, calories, profile, goalChoices, importKey, endpoint] = await Promise.all([
    getHealthDays(userId, from, today),
    getCalories(userId, today),
    db.healthProfile.findUnique({ where: { userId }, select: { heightCm: true, birthYear: true, sex: true, activity: true } }),
    weightGoalChoices(userId),
    db.importToken.findUnique({ where: { userId }, select: { prefix: true, createdAt: true, lastUsedAt: true } }),
    importEndpoint(),
  ]);
  const days = fillDays(stored, from, today);
  const day = days.find((d) => d.date === dateKey)!;
  const week = summarize(days.slice(-7));

  const prev = addDays(date, -1);
  const prevKey = editableDate(toDateKey(prev), today) ? toDateKey(prev) : null;
  const nextKey = dateKey < todayKey ? toDateKey(addDays(date, 1)) : null;
  const series = (pick: (d: HealthDayView) => number | null) => days.map((d) => ({ date: d.date, value: pick(d) }));

  return (
    <div className="flex flex-col gap-6">
      {calories && <CalorieCard view={calories} profileHref="#profile" />}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="first-letter:uppercase">
            {dateKey === todayKey ? "Сегодня, " : ""}
            {formatWeekdayDateKey(dateKey)}
          </CardTitle>
          <div className="flex gap-1">
            <DayLink date={prevKey} label="Предыдущий день">
              <ChevronLeft />
            </DayLink>
            <DayLink date={nextKey && nextKey === todayKey ? "" : nextKey} label="Следующий день">
              <ChevronRight />
            </DayLink>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <HealthDayForm key={`${dateKey}:${formKey(day)}`} date={dateKey} values={day ?? EMPTY_VALUES} />
          <div className="flex flex-col gap-2">
            <h2 className="text-sm text-muted-foreground">Тренировки</h2>
            <WorkoutList key={dateKey} date={dateKey} workouts={day.workouts} />
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="week-title" className="flex flex-col gap-3">
        <h2 id="week-title" className="text-lg font-semibold">
          Последние 7 дней
        </h2>
        <HealthSummaryTiles summary={week} />
      </section>

      <section aria-labelledby="charts-title" className="flex flex-col gap-3">
        <h2 id="charts-title" className="text-lg font-semibold">
          За {CHART_DAYS} дней
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <ChartCard title="Съедено" unit="ккал">
            <HealthChart kind="bar" unit="ккал" data={series((d) => d.caloriesIn)} />
          </ChartCard>
          <ChartCard title="Шаги" unit="шагов в день">
            <HealthChart kind="bar" unit="шагов" data={series((d) => d.steps)} />
          </ChartCard>
          <ChartCard title="Сон" unit="часов">
            <HealthChart kind="bar" unit="ч" data={series((d) => d.sleepHours)} />
          </ChartCard>
          <ChartCard title="Вес" unit="кг">
            <HealthChart kind="line" unit="кг" data={series((d) => d.weight)} />
          </ChartCard>
        </div>
      </section>

      <HistoryTable days={days} />

      <section aria-labelledby="iphone" className="flex scroll-mt-20 flex-col gap-3">
        <div>
          <h2 id="iphone" className="text-lg font-semibold">
            Импорт с iPhone
          </h2>
          <p className="text-sm text-muted-foreground">Шаги, сон, вес и тренировки с браслета — через «Здоровье» и «Быструю команду».</p>
        </div>
        <Card>
          <CardContent>
            <IphoneImport
              endpoint={endpoint}
              keyInfo={
                importKey && {
                  prefix: importKey.prefix,
                  createdAt: importKey.createdAt.toISOString(),
                  lastUsedAt: importKey.lastUsedAt?.toISOString() ?? null,
                }
              }
            />
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="profile" className="flex scroll-mt-20 flex-col gap-3">
        <div>
          <h2 id="profile" className="text-lg font-semibold">
            Данные для нормы калорий
          </h2>
          <p className="text-sm text-muted-foreground">
            Если одна из целей — похудеть или набрать массу, по ним посчитаю, сколько есть в день.
          </p>
        </div>
        <Card>
          <CardContent>
            <HealthProfileForm profile={profile} goals={goalChoices} />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** Today lives at plain /health; `date` "" links there, null renders a disabled button. */
function DayLink({ date, label, children }: { date: string | null; label: string; children: React.ReactNode }) {
  if (date === null) {
    return (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="outline" size="icon" aria-label={label} asChild>
      <Link href={date ? `/health?date=${date}` : "/health"}>{children}</Link>
    </Button>
  );
}

function ChartCard({ title, unit, children }: { title: string; unit: string; children: React.ReactNode }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{unit}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Every logged day, newest first: the table view behind the charts, and a way to open a day for editing. */
function HistoryTable({ days }: { days: HealthDayView[] }) {
  const logged = days.filter(hasData).reverse();
  const cell = (value: number | null) => (value === null ? "—" : formatNumber(value));
  return (
    <section aria-labelledby="history-title" className="flex flex-col gap-3">
      <h2 id="history-title" className="text-lg font-semibold">
        Записи
      </h2>
      {logged.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Пока пусто. Записи за последние {HEALTH_EDIT_DAYS} дней можно дополнить в любой момент.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/8">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="px-3 py-2 font-normal">День</th>
                <th className="px-3 py-2 text-right font-normal">Ккал</th>
                <th className="px-3 py-2 text-right font-normal">Шаги</th>
                <th className="px-3 py-2 text-right font-normal" title="Активная энергия из «Здоровья»">
                  Движение, ккал
                </th>
                <th className="px-3 py-2 text-right font-normal">Сон, ч</th>
                <th className="px-3 py-2 text-right font-normal">Вес, кг</th>
                <th className="px-3 py-2 text-right font-normal">Энергия</th>
                <th className="px-3 py-2 font-normal">Тренировки</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {logged.map((d) => (
                <tr key={d.date} className="border-b last:border-0">
                  <td className="px-3 py-2 whitespace-nowrap">
                    <Link href={`/health?date=${d.date}`} className="underline-offset-2 hover:underline">
                      {formatWeekdayDateKey(d.date)}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right">{cell(d.caloriesIn)}</td>
                  <td className="px-3 py-2 text-right">{cell(d.steps)}</td>
                  <td className="px-3 py-2 text-right">{cell(d.activeCalories)}</td>
                  <td className="px-3 py-2 text-right">{cell(d.sleepHours)}</td>
                  <td className="px-3 py-2 text-right">{cell(d.weight)}</td>
                  <td className="px-3 py-2 text-right" title={d.energy ? ENERGY_LABELS[d.energy - 1] : undefined}>
                    {d.energy ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {d.workouts.length
                      ? d.workouts.map((w) => `${WORKOUT_TYPE_LABEL[w.type]} ${w.minutes} мин`).join(", ")
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** This site's import address, as the browser reached it (so it is right on Vercel and locally). */
async function importEndpoint(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/api/health/import`;
}
