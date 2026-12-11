import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CalorieCard } from "@/components/health/calorie-card";
import { HealthDayForm } from "@/components/health/health-day-form";
import { WorkoutList } from "@/components/health/workout-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { addDays, parseDateKey } from "@/lib/dates";
import { formatNumber, plural } from "@/lib/format";
import { EMPTY_VALUES, formKey, summarize } from "@/lib/health";
import { getHealthDays } from "@/lib/health-data";
import { getCalories } from "@/lib/body-data";

/** Today's health check-in and workouts on the dashboard, with a one-line week summary. */
export async function HealthCard({ userId, today }: { userId: string; today: string }) {
  const todayDate = parseDateKey(today)!;
  const days = await getHealthDays(userId, addDays(todayDate, -6), todayDate);
  const day = days.find((d) => d.date === today);
  const week = summarize(days);

  const parts = [
    week.caloriesIn !== null && `${formatNumber(Math.round(week.caloriesIn))} ккал в день`,
    week.steps !== null && `${formatNumber(Math.round(week.steps))} шагов`,
    week.sleepHours !== null && `сон ${formatNumber(Math.round(week.sleepHours * 10) / 10)} ч`,
    week.workouts > 0 && `${week.workouts} ${plural(week.workouts, ["тренировка", "тренировки", "тренировок"])}`,
  ].filter(Boolean);

  return (
    <Card>
      <CardHeader className="flex flex-row items-baseline justify-between gap-2">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-lg font-semibold">Здоровье</CardTitle>
          <CardDescription>{parts.length ? `За 7 дней: ${parts.join(" · ")}` : "Как ты сегодня?"}</CardDescription>
        </div>
        <Link href="/health" className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          История
          <ArrowRight className="size-4" />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Keyed by the values too: a weigh-in logged on the goal card updates the form. */}
        <HealthDayForm key={`${today}:${formKey(day)}`} date={today} values={day ?? EMPTY_VALUES} />
        <div className="flex flex-col gap-2">
          <h3 className="text-sm text-muted-foreground">Тренировки сегодня</h3>
          <WorkoutList date={today} workouts={day?.workouts ?? []} />
        </div>
      </CardContent>
    </Card>
  );
}

/** The calorie budget, only when the plan has a body-weight goal. */
export async function CalorieSection({ userId, today }: { userId: string; today: string }) {
  const view = await getCalories(userId, parseDateKey(today)!);
  return view ? <CalorieCard view={view} profileHref="/health#profile" /> : null;
}
