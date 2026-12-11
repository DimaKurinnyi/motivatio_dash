import Link from "next/link";
import { PlanMenu } from "@/components/dashboard/plan-menu";
import { StreakBadge } from "@/components/dashboard/streak-badge";
import { PaceStatus } from "@/components/pace-status";
import { ExpectedTickLegend, ProgressBar } from "@/components/progress-bar";
import { Card, CardContent } from "@/components/ui/card";
import type { DashboardView, GoalView } from "@/lib/dashboard";
import {
  addDays,
  MONTH_WEEKS,
  parseDateKey,
  PLAN_DAYS,
  PLAN_MONTHS,
  PLAN_WEEKS,
  toDateKey,
  type PlanPosition,
} from "@/lib/dates";
import { formatDateKey, plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { toPercent } from "@/lib/progress";
import { cn } from "@/lib/utils";

/** Where the plan is in time, and how far along it is: overall and per goal. */
export function DashboardHeader({ view }: { view: DashboardView }) {
  const { position } = view;
  const endDate = toDateKey(addDays(parseDateKey(view.startDate)!, PLAN_DAYS - 1));

  return (
    <Card>
      <CardContent className="flex flex-col gap-6 py-2">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-10">
          <section className="flex flex-col gap-4" aria-label="Время">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">
                  {position.finished ? "План завершён" : "Идёт план на 6 месяцев"}
                </p>
                <p className="text-4xl font-semibold tracking-tight">
                  День {position.day}
                  <span className="text-lg font-normal text-muted-foreground"> из {PLAN_DAYS}</span>
                </p>
              </div>
              <StreakBadge streak={view.streak} />
            </div>
            <MonthTimeline position={position} />
            <div className="text-sm">
              <p className="font-medium">
                Месяц {position.month} из {PLAN_MONTHS} · неделя {position.week} из {PLAN_WEEKS}
              </p>
              <p className="text-muted-foreground">
                {formatDateKey(view.startDate)} — {formatDateKey(endDate)}
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-4 md:border-l md:pl-10" aria-label="Общий прогресс">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div>
                <p className="text-sm text-muted-foreground">Общий прогресс</p>
                <p className="text-4xl font-semibold tracking-tight">{toPercent(view.progress)}%</p>
              </div>
              <PaceStatus progress={view.progress} expected={view.expected} className="mb-1" />
            </div>
            <ProgressBar value={view.progress} expected={view.expected} size="lg" label="Общий прогресс" />
            <ExpectedTickLegend />
          </section>
        </div>
        <section className="flex flex-col gap-2 border-t pt-4" aria-labelledby="goals-progress-heading">
          <div className="flex items-center justify-between gap-2">
            <h2 id="goals-progress-heading" className="text-sm text-muted-foreground">
              Прогресс по целям
            </h2>
            <PlanMenu goals={view.goals} previousPlan={view.previousPlan} />
          </div>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-4">
            {view.goals.map((goal) => (
              <GoalProgressRow key={goal.id} goal={goal} />
            ))}
          </ul>
        </section>
      </CardContent>
    </Card>
  );
}

function GoalProgressRow({ goal }: { goal: GoalView }) {
  const isMetric = goal.type === "METRIC" && goal.metric !== null;
  return (
    <li style={goalColorStyle(goal.order)}>
      <Link
        href={`/goals/${goal.id}`}
        className="-mx-2 flex h-full flex-col gap-2 rounded-lg px-2 py-2 hover:bg-muted/70"
      >
        <span className="flex items-start gap-2 text-sm">
          <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-goal" />
          <span className="line-clamp-2 min-w-0 flex-1 font-medium">{goal.title}</span>
          <span className="shrink-0 text-base font-semibold tabular-nums">{toPercent(goal.progress)}%</span>
        </span>
        <span className="mt-auto" />
        <ProgressBar value={goal.progress} expected={goal.expected} size="sm" label={`Прогресс цели «${goal.title}»`} />
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {isMetric
            ? goal.metric?.trend
              ? "по среднему весу за 7 дней"
              : "по последнему замеру"
            : `${goal.tasksDone} из ${goal.tasksTotal} ${plural(goal.tasksTotal, ["задачи", "задач", "задач"])}`}
          <PaceStatus
            progress={goal.progress}
            expected={goal.expected}
            tasksBehind={isMetric ? undefined : Math.max(0, goal.tasksDue - goal.tasksDone)}
          />
        </span>
      </Link>
    </li>
  );
}

/** Six month segments; the current one fills as its days pass. */
function MonthTimeline({ position }: { position: PlanPosition }) {
  return (
    <ol className="grid grid-cols-6 gap-1.5" aria-label="Месяцы плана">
      {MONTH_WEEKS.map(([fromWeek, toWeek], index) => {
        const month = index + 1;
        const firstDay = (fromWeek - 1) * 7 + 1;
        const lastDay = toWeek * 7;
        const fill = position.finished
          ? 1
          : Math.min(Math.max((position.day - firstDay + 1) / (lastDay - firstDay + 1), 0), 1);
        const current = month === position.month && !position.finished;
        return (
          <li key={month} className="flex flex-col gap-1.5">
            <span className="block h-2 overflow-hidden rounded-full bg-muted">
              <span className="block h-full rounded-full bg-foreground/75" style={{ width: `${fill * 100}%` }} />
            </span>
            <span className={cn("text-xs text-muted-foreground", current && "font-semibold text-foreground")}>
              {current && <span className="max-sm:hidden">месяц </span>}
              {month}
              <span className="sr-only">{fill === 1 ? " — пройден" : current ? " — идёт сейчас" : " — впереди"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
