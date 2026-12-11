import Link from "next/link";
import { ArrowRight, Check, Replace } from "lucide-react";
import { MetricChart } from "@/components/dashboard/metric-chart";
import { MetricLogForm } from "@/components/dashboard/metric-log-form";
import { PaceStatus } from "@/components/pace-status";
import { ProgressBar } from "@/components/progress-bar";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardView, GoalView, HabitView, MilestoneView } from "@/lib/dashboard";
import { formatNumber, plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { GOAL_TYPE_LABEL } from "@/lib/labels";
import { toPercent } from "@/lib/progress";
import { cn } from "@/lib/utils";

type CardProps = { goal: GoalView; view: DashboardView };

/** One card per goal; its body depends on the goal type. */
export function GoalCard({ goal, view }: CardProps) {
  switch (goal.type) {
    case "SKILL":
      return <GoalCardSkill goal={goal} view={view} />;
    case "METRIC":
      return <GoalCardMetric goal={goal} view={view} />;
    case "HABIT":
      return <GoalCardHabit goal={goal} view={view} />;
    case "PROJECT":
      return <GoalCardProject goal={goal} view={view} />;
  }
}

// Skill: the six month-stages as a checklist.
export function GoalCardSkill({ goal, view }: CardProps) {
  return (
    <GoalCardFrame goal={goal}>
      <MilestoneList milestones={goal.milestones} currentMonth={view.position.month} />
      {goal.habit && <HabitLine habit={goal.habit} />}
    </GoalCardFrame>
  );
}

// Project: month-stages with the share of done tasks in each.
export function GoalCardProject({ goal, view }: CardProps) {
  return (
    <GoalCardFrame goal={goal}>
      <MilestoneList milestones={goal.milestones} currentMonth={view.position.month} withBars />
      {goal.habit && <HabitLine habit={goal.habit} />}
    </GoalCardFrame>
  );
}

// Metric: the value over time toward the target, and a way to log a new one.
export function GoalCardMetric({ goal, view }: CardProps) {
  const metric = goal.metric;
  if (!metric) {
    return (
      <GoalCardFrame goal={goal}>
        <p className="text-sm text-muted-foreground">У этой цели нет числовой метрики.</p>
      </GoalCardFrame>
    );
  }
  const current = metric.last ?? metric.start;
  const change = current - metric.start;
  return (
    <GoalCardFrame goal={goal}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p>
          <span className="text-3xl font-semibold tracking-tight tabular-nums">{formatNumber(current)}</span>{" "}
          <span className="text-muted-foreground">{metric.unit}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {metric.last === null
            ? "замеров ещё нет"
            : `${change > 0 ? "+" : change < 0 ? "−" : "±"}${formatNumber(Math.abs(change))} ${metric.unit} от старта`}
          {metric.trend && metric.last !== null && " · среднее за 7 дней"}
          {" · "}
          цель {formatNumber(metric.target)} {metric.unit}
        </p>
      </div>
      <MetricChart
        startDate={goal.startDate}
        today={view.today}
        unit={metric.unit}
        start={metric.start}
        target={metric.target}
        logs={metric.logs}
      />
      <MetricLogForm goalId={goal.id} unit={metric.unit} today={view.today} minDate={goal.startDate} />
      {goal.habit && <HabitLine habit={goal.habit} />}
    </GoalCardFrame>
  );
}

// Habit: regularity this week and over the last 7 days.
export function GoalCardHabit({ goal }: CardProps) {
  const habit = goal.habit;
  return (
    <GoalCardFrame goal={goal}>
      {habit ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            <span className="font-medium">{habit.title}</span>
            <span className="text-muted-foreground"> · на этой неделе </span>
            <span className="font-semibold tabular-nums">
              {habit.thisWeek} из {habit.perWeek}
            </span>
          </p>
          <LastDays habit={habit} />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Регулярное действие не задано.</p>
      )}
      {goal.currentMilestone && (
        <p className="rounded-lg bg-goal/10 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Этап месяца: </span>
          {goal.currentMilestone.title}
        </p>
      )}
    </GoalCardFrame>
  );
}

function GoalCardFrame({ goal, children }: { goal: GoalView; children: React.ReactNode }) {
  const isMetric = goal.type === "METRIC" && goal.metric !== null;
  return (
    <Card style={goalColorStyle(goal.order)} className="border-t-4 border-t-goal">
      <CardHeader className="gap-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-goal/12 px-2 py-0.5 text-xs font-medium">
              <span aria-hidden className="size-2 rounded-full bg-goal" />
              {GOAL_TYPE_LABEL[goal.type]}
            </span>
            <CardTitle className="text-lg leading-snug font-semibold">
              <Link href={`/goals/${goal.id}`} className="hover:underline">
                {goal.title}
              </Link>
            </CardTitle>
          </div>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{toPercent(goal.progress)}%</span>
        </div>
        <ProgressBar value={goal.progress} expected={goal.expected} label={`Прогресс цели «${goal.title}»`} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {isMetric
              ? goal.metric?.trend
                ? "прогресс по среднему весу за 7 дней"
                : "прогресс по последнему замеру"
              : `выполнено ${goal.tasksDone} из ${goal.tasksTotal} ${plural(goal.tasksTotal, ["задачи", "задач", "задач"])}`}
          </span>
          <PaceStatus
            progress={goal.progress}
            expected={goal.expected}
            tasksBehind={isMetric ? undefined : Math.max(0, goal.tasksDue - goal.tasksDone)}
          />
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">{children}</CardContent>
      <CardFooter className="justify-between gap-2">
        <Link href={`/goals/${goal.id}`} className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
          Все задачи цели
          <ArrowRight className="size-4" />
        </Link>
        <Link
          href={`/goals/${goal.id}/replace`}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Replace className="size-3.5" />
          Заменить цель
        </Link>
      </CardFooter>
    </Card>
  );
}

function MilestoneList({
  milestones,
  currentMonth,
  withBars = false,
}: {
  milestones: MilestoneView[];
  currentMonth: number;
  withBars?: boolean;
}) {
  return (
    <ol className="flex flex-col gap-0.5" aria-label="Этапы по месяцам">
      {milestones.map((m) => {
        const current = m.month === currentMonth;
        const share = m.total ? m.done / m.total : 0;
        return (
          <li key={m.id} className={cn("flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm", current && "bg-goal/10")}>
            <MonthBadge milestone={m} current={current} past={m.month < currentMonth} />
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate", current ? "font-medium" : m.month > currentMonth && "text-muted-foreground")}>
                {m.title}
              </span>
              {withBars && <ProgressBar value={share} size="sm" label={`Этап ${m.month}`} className="mt-1.5" />}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {m.done}/{m.total}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Month number in a circle: filled with a check when done, ringed when current. */
function MonthBadge({ milestone, current, past }: { milestone: MilestoneView; current: boolean; past: boolean }) {
  const done = milestone.total > 0 && milestone.done === milestone.total;
  const status = done ? "выполнен" : current ? "идёт сейчас" : past ? "не закончен" : "впереди";
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
        done ? "bg-goal text-white" : current ? "bg-card text-foreground ring-2 ring-goal" : "bg-muted text-muted-foreground",
      )}
    >
      {done ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : milestone.month}
      <span className="sr-only">
        Месяц {milestone.month}: {status}
      </span>
    </span>
  );
}

function HabitLine({ habit }: { habit: HabitView }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-goal/10 px-3 py-2 text-sm">
      <span className="truncate">{habit.title}</span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {habit.thisWeek} из {habit.perWeek} на неделе
      </span>
    </div>
  );
}

const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "short", timeZone: "UTC" });

function LastDays({ habit }: { habit: HabitView }) {
  return (
    <ol className="flex gap-1.5" aria-label="Последние 7 дней">
      {habit.lastDays.map((day, i) => (
        <li key={day.date} className="flex flex-1 flex-col items-center gap-1">
          <span
            className={cn(
              "flex h-8 w-full max-w-10 items-center justify-center rounded-md",
              day.done ? "bg-goal text-white" : "bg-muted",
              i === habit.lastDays.length - 1 && !day.done && "ring-2 ring-goal/40 ring-inset",
            )}
          >
            {day.done && <Check className="size-4" strokeWidth={3} aria-hidden />}
            <span className="sr-only">{day.done ? "сделано" : "не отмечено"}</span>
          </span>
          <span className="text-xs text-muted-foreground">{weekday.format(Date.parse(`${day.date}T00:00:00Z`))}</span>
        </li>
      ))}
    </ol>
  );
}
