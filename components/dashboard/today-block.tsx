import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import { HabitToggle } from "@/components/dashboard/habit-toggle";
import { TaskItem } from "@/components/dashboard/task-item";
import { ProgressBar } from "@/components/progress-bar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardView, GoalView, TaskView } from "@/lib/dashboard";
import { daysBetween, parseDateKey, toDateKey, weekRange } from "@/lib/dates";
import { formatShortDateKey, formatWeekdayDateKey, plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";

export function TodayBlock({ view }: { view: DashboardView }) {
  const [from, to] = weekRange(parseDateKey(view.startDate)!, view.position.week);
  const daysLeft = Math.max(0, daysBetween(parseDateKey(view.today)!, to));
  const done = view.weekTasks.filter((t) => t.done).length;
  const total = view.weekTasks.length;
  const orderOf = new Map(view.goals.map((g) => [g.id, g.order]));

  return (
    <Card>
      <CardHeader className="gap-4">
        <div>
          <CardTitle className="text-xl font-semibold">Сегодня</CardTitle>
          <CardDescription className="first-letter:uppercase">{formatWeekdayDateKey(view.today)}</CardDescription>
        </div>
        <div className="rounded-lg bg-muted/70 p-3">
          <p className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-medium">Неделя {view.position.week}</span>
            <span className="text-xs text-muted-foreground">
              {formatShortDateKey(toDateKey(from))} — {formatShortDateKey(toDateKey(to))}
            </span>
          </p>
          <ProgressBar value={total ? done / total : 0} size="sm" label="Задачи недели" className="mt-2.5" />
          <p className="mt-2 text-xs text-muted-foreground">
            сделано {done} из {total}
            {" · "}
            {daysLeft > 0 ? `до конца недели ${daysLeft} ${plural(daysLeft, ["день", "дня", "дней"])}` : "последний день недели"}
          </p>
          <ReviewLink week={view.position.week} dayOfWeek={daysBetween(from, parseDateKey(view.today)!) + 1} lastDay={daysLeft === 0} />
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {view.habits.length > 0 && (
          <Section title="Привычки">
            {view.habits.map((habit) => (
              <div key={habit.goalId} style={goalColorStyle(orderOf.get(habit.goalId) ?? 0)}>
                <HabitToggle
                  goalId={habit.goalId}
                  date={view.today}
                  done={habit.doneToday}
                  label={habit.title}
                  meta={`${habit.thisWeek} из ${habit.perWeek} на этой неделе · ${habit.goalTitle}`}
                />
              </div>
            ))}
          </Section>
        )}

        <Section title="Задачи недели">
          {total === 0 ? (
            <p className="px-2 text-sm text-muted-foreground">На эту неделю задач нет.</p>
          ) : (
            byGoal(view.goals, view.weekTasks).map(({ goal, tasks }) => <TaskGroup key={goal.id} goal={goal} tasks={tasks} />)
          )}
        </Section>

        {view.overdueTasks.length > 0 && (
          <Section
            title={`С прошлых недель · ${view.overdueTasks.length}`}
            icon={<History className="size-3.5 text-status-warning" aria-hidden />}
          >
            {byGoal(view.goals, view.overdueTasks).map(({ goal, tasks }) => (
              <TaskGroup key={goal.id} goal={goal} tasks={tasks} showWeek />
            ))}
          </Section>
        )}
      </CardContent>
    </Card>
  );
}

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {icon}
        {title}
      </h3>
      {children}
    </section>
  );
}

function byGoal(goals: GoalView[], tasks: TaskView[]) {
  return goals
    .map((goal) => ({ goal, tasks: tasks.filter((t) => t.goalId === goal.id) }))
    .filter((group) => group.tasks.length > 0);
}

/** Tasks of one goal under its name, tied together by a line in the goal's color. */
function TaskGroup({ goal, tasks, showWeek = false }: { goal: GoalView; tasks: TaskView[]; showWeek?: boolean }) {
  const done = tasks.filter((t) => t.done).length;
  return (
    <div style={goalColorStyle(goal.order)}>
      <p className="flex items-center gap-2 px-2 text-sm font-medium">
        <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-goal" />
        <span className="min-w-0 flex-1 truncate">{goal.title}</span>
        {!showWeek && (
          <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
            {done}/{tasks.length}
          </span>
        )}
      </p>
      <ul className="mt-1 ml-[13px] border-l-2 border-goal/35 pl-1">
        {tasks.map((task) => (
          <TaskItem
            key={task.id}
            id={task.id}
            title={task.title}
            week={task.week}
            done={task.done}
            meta={showWeek ? `неделя ${task.week}` : undefined}
          />
        ))}
      </ul>
    </div>
  );
}

/** The weekly review is due on the week's last day, and still at hand on the first day of the next. */
function ReviewLink({ week, dayOfWeek, lastDay }: { week: number; dayOfWeek: number; lastDay: boolean }) {
  const [href, label, prominent] = lastDay
    ? ["/review", "Последний день недели — подведи итоги", true]
    : dayOfWeek === 1 && week > 1
      ? [`/review?week=${week - 1}`, `Неделя ${week - 1} закончилась — посмотри итоги`, true]
      : ["/review", "Обзор недели", false];
  return (
    <Link
      href={href}
      className={
        prominent
          ? "mt-3 flex items-center justify-between gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          : "mt-2 flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
      }
    >
      {label}
      <ArrowRight className={prominent ? "size-4" : "size-3.5"} />
    </Link>
  );
}
