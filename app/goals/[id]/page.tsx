import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Replace, Sparkles } from "lucide-react";
import { addPlanTask, renamePlanItem } from "@/app/goals/actions";
import { AddTaskForm } from "@/components/add-task-form";
import { DeleteMetricLog } from "@/components/dashboard/delete-metric-log";
import { HabitToggle } from "@/components/dashboard/habit-toggle";
import { InlineEdit } from "@/components/inline-edit";
import { MetricChart } from "@/components/dashboard/metric-chart";
import { MetricLogForm } from "@/components/dashboard/metric-log-form";
import { TaskItem } from "@/components/dashboard/task-item";
import { PaceStatus } from "@/components/pace-status";
import { ExpectedTickLegend, ProgressBar } from "@/components/progress-bar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDashboard, type MilestoneView } from "@/lib/dashboard";
import { MONTH_WEEKS } from "@/lib/dates";
import { formatDateKey, formatNumber, plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { GOAL_TYPE_LABEL } from "@/lib/labels";
import { toPercent } from "@/lib/progress";
import { requireUserId } from "@/lib/session";
import { cn } from "@/lib/utils";

export default function GoalPage({ params }: PageProps<"/goals/[id]">) {
  return (
    <>
      <Link href="/dashboard" className="mb-4 flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Дашборд
      </Link>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <GoalDetail params={params} />
      </Suspense>
    </>
  );
}

async function GoalDetail({ params }: Pick<PageProps<"/goals/[id]">, "params">) {
  const { id } = await params;
  const userId = await requireUserId();
  const view = await getDashboard(userId);
  if (!view) redirect("/onboarding");
  const goal = view.goals.find((g) => g.id === id);
  if (!goal) notFound();

  const { metric, habit } = goal;
  const isMetric = goal.type === "METRIC" && metric !== null;

  return (
    <div className="flex flex-col gap-6" style={goalColorStyle(goal.order)}>
      <Card className="border-t-4 border-t-goal">
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-goal/12 px-2 py-0.5 text-xs font-medium">
              <span aria-hidden className="size-2 rounded-full bg-goal" />
              {GOAL_TYPE_LABEL[goal.type]}
            </span>
            {!view.position.finished && (
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/replan?goal=${goal.id}`}>
                    <Sparkles />
                    Пересобрать с ИИ
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/goals/${goal.id}/replace`}>
                    <Replace />
                    Заменить цель
                  </Link>
                </Button>
              </div>
            )}
          </div>
          <div className="flex items-start justify-between gap-4">
            <InlineEdit
              value={goal.title}
              onSave={renamePlanItem.bind(null, "goal", goal.id)}
              label="цель"
              as="h1"
              textClassName="text-2xl leading-tight font-semibold tracking-tight"
              inputClassName="h-9 text-lg font-semibold"
            />
            <span className="text-3xl font-semibold tracking-tight tabular-nums">{toPercent(goal.progress)}%</span>
          </div>
          <p className="text-sm">
            <span className="text-muted-foreground">Критерий успеха: </span>
            {goal.successCriteria}
          </p>
          <ProgressBar value={goal.progress} expected={goal.expected} size="lg" label="Прогресс цели" />
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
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
          <ExpectedTickLegend />
          {goal.assumptions.length > 0 && (
            <ul className="flex flex-col gap-1.5 border-t pt-4 text-sm">
              {goal.assumptions.map((a) => (
                <li key={a} className="flex items-start gap-2">
                  <Badge variant="outline" className="mt-0.5 shrink-0">
                    допущение
                  </Badge>
                  {a}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {metric && (
        <Card>
          <CardHeader>
            <CardTitle className="text-3xl font-semibold tracking-tight tabular-nums">
              {formatNumber(metric.last ?? metric.start)} <span className="text-base font-normal text-muted-foreground">{metric.unit}</span>
            </CardTitle>
            <CardDescription>
              {metric.trend && metric.last !== null && "среднее за 7 дней · "}старт {formatNumber(metric.start)} · цель{" "}
              {formatNumber(metric.target)} {metric.unit}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <MetricChart
              startDate={goal.startDate}
              today={view.today}
              unit={metric.unit}
              start={metric.start}
              target={metric.target}
              logs={metric.logs}
              height={240}
            />
            <MetricLogForm goalId={goal.id} unit={metric.unit} today={view.today} minDate={goal.startDate} />
            {metric.logs.length > 0 && (
              <table className="w-full text-sm">
                <caption className="sr-only">Все записи метрики</caption>
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1 font-normal">Дата</th>
                    <th className="py-1 font-normal">Значение, {metric.unit}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...metric.logs].reverse().map((log) => (
                    <tr key={log.id} className="border-t">
                      <td className="py-1">{formatDateKey(log.date)}</td>
                      <td className="py-1">{formatNumber(log.value)}</td>
                      <td className="py-1 text-right">
                        <DeleteMetricLog logId={log.id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      )}

      {habit && (
        <Card>
          <CardHeader>
            <CardTitle>{habit.title}</CardTitle>
            <CardDescription>
              {habit.thisWeek} из {habit.perWeek} на этой неделе. Можно отметить пропущенные дни.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1 sm:grid-cols-2">
            {[...habit.lastDays]
              .filter((day) => day.date >= goal.startDate)
              .reverse()
              .map((day) => (
                <HabitToggle
                  key={day.date}
                  goalId={goal.id}
                  date={day.date}
                  done={day.done}
                  label={day.date === view.today ? "Сегодня" : formatDateKey(day.date)}
                />
              ))}
          </CardContent>
        </Card>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="text-lg font-semibold">
          План по месяцам
        </h2>
        {goal.milestones.map((milestone) => (
          <MilestoneSection
            key={milestone.id}
            milestone={milestone}
            currentMonth={view.position.month}
            currentWeek={view.position.week}
          />
        ))}
      </section>
    </div>
  );
}

/** A month as a collapsible row; only the current month starts open. */
function MilestoneSection({
  milestone,
  currentMonth,
  currentWeek,
}: {
  milestone: MilestoneView;
  currentMonth: number;
  currentWeek: number;
}) {
  const [from, to] = MONTH_WEEKS[milestone.month - 1];
  const weeks = [...new Set(milestone.tasks.map((t) => t.week))].sort((a, b) => a - b);
  const current = milestone.month === currentMonth;
  const done = milestone.total > 0 && milestone.done === milestone.total;

  return (
    <details
      open={current}
      className={cn(
        "group overflow-hidden rounded-xl bg-card shadow-[0_1px_2px_rgb(20_20_50/0.05),0_4px_14px_rgb(20_20_50/0.05)] ring-1 ring-foreground/8",
        current && "ring-2 ring-goal",
      )}
    >
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums",
            done ? "bg-goal text-white" : current ? "bg-goal/15 text-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {done ? <Check className="size-4" strokeWidth={3} aria-hidden /> : milestone.month}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">
            Месяц {milestone.month} · недели {from}–{to}
            {current && <span className="font-semibold text-foreground"> · сейчас</span>}
          </span>
          <span className="block truncate font-medium">{milestone.title}</span>
        </span>
        <span className="hidden w-28 shrink-0 sm:block">
          <ProgressBar value={milestone.total ? milestone.done / milestone.total : 0} size="sm" label={`Месяц ${milestone.month}`} />
        </span>
        <span className="w-12 shrink-0 text-right text-sm text-muted-foreground tabular-nums">
          {milestone.done}/{milestone.total}
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
      </summary>
      <div className="flex flex-col gap-3 border-t px-2 py-3">
        <InlineEdit
          value={milestone.title}
          onSave={renamePlanItem.bind(null, "milestone", milestone.id)}
          label={`этап месяца ${milestone.month}`}
          prefix={<span className="text-muted-foreground">Результат месяца: </span>}
          className="mx-2"
          textClassName="text-sm"
          inputClassName="h-8 text-sm"
        />
        {weeks.map((week) => (
          <section key={week}>
            <h3
              className={cn(
                "mx-2 mb-1 w-fit text-xs font-medium text-muted-foreground",
                week === currentWeek && "rounded-full bg-goal/15 px-2 py-0.5 font-semibold text-foreground",
              )}
            >
              Неделя {week}
              {week === currentWeek && " · сейчас"}
            </h3>
            <ul>
              {milestone.tasks
                .filter((t) => t.week === week)
                .map((task) => (
                  <TaskItem key={task.id} id={task.id} title={task.title} week={task.week} done={task.done} />
                ))}
            </ul>
          </section>
        ))}
        <div className="mx-2 border-t pt-3">
          <AddTaskForm
            weeks={[from, to]}
            defaultWeek={Math.min(Math.max(currentWeek, from), to)}
            onAdd={addPlanTask.bind(null, milestone.id)}
          />
        </div>
      </div>
    </details>
  );
}
