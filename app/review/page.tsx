import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { ProgressBar } from "@/components/progress-bar";
import { MoveUndoneButton } from "@/components/review/move-undone-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatShortDateKey, plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { MOOD_LABELS } from "@/lib/labels";
import { getWeekReview, type GoalWeek } from "@/lib/review";
import { requireUserId } from "@/lib/session";

const tasks = (n: number) => `${n} ${plural(n, ["задача", "задачи", "задач"])}`;

export default function ReviewPage({ searchParams }: PageProps<"/review">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Review searchParams={searchParams} />
    </Suspense>
  );
}

async function Review({ searchParams }: Pick<PageProps<"/review">, "searchParams">) {
  const userId = await requireUserId();
  const { week } = await searchParams;
  const review = await getWeekReview(userId, typeof week === "string" ? Number(week) : undefined);
  if (!review) redirect("/onboarding");

  const planned = review.goals.reduce((sum, g) => sum + g.planned.total, 0);
  const done = review.goals.reduce((sum, g) => sum + g.planned.done, 0);
  const doneInWeek = review.goals.reduce((sum, g) => sum + g.doneInWeek, 0);
  const undone = review.goals.reduce((sum, g) => sum + g.undone.length, 0);
  const moved = review.goals.reduce((sum, g) => sum + g.moved.length, 0);
  const next = review.goals.reduce((sum, g) => sum + g.next.length, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {formatShortDateKey(review.from)} — {formatShortDateKey(review.to)}
            {!review.complete && " · неделя ещё идёт"}
          </p>
          <h1 className="text-2xl font-semibold">Итоги недели {review.week}</h1>
        </div>
        <nav aria-label="Другие недели" className="flex gap-1">
          {review.week > 1 && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/review?week=${review.week - 1}`}>
                <ChevronLeft />
                Неделя {review.week - 1}
              </Link>
            </Button>
          )}
          {review.week < review.currentWeek && (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/review?week=${review.week + 1}`}>
                Неделя {review.week + 1}
                <ChevronRight />
              </Link>
            </Button>
          )}
        </nav>
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tile label="Сделано из плана недели" value={`${done} из ${planned}`}>
          {doneInWeek > done ? `и ещё ${doneInWeek - done} с других недель` : `всего отмечено ${tasks(doneInWeek)}`}
        </Tile>
        <Tile label="Перенесено дальше" value={String(moved)}>
          {undone > 0
            ? `не сделано ${undone} — ${review.complete ? "можно перенести" : "время ещё есть"}`
            : "ничего не висит"}
        </Tile>
        <Tile label={`Неделя ${review.week + 1}`} value={tasks(next)}>
          запланировано
        </Tile>
      </dl>

      {review.journal.entries > 0 && (
        <p className="text-sm text-muted-foreground">
          В журнале {review.journal.entries} {plural(review.journal.entries, ["запись", "записи", "записей"])} за неделю
          {review.journal.averageMood !== null &&
            ` · средняя оценка дня ${formatNumber(review.journal.averageMood)} из 5 (${MOOD_LABELS[Math.round(review.journal.averageMood) - 1]})`}
          .
        </p>
      )}

      {review.goals.map((goal) => (
        <GoalReview key={goal.id} goal={goal} week={review.week} />
      ))}

      <Card>
        <CardContent className="flex flex-col gap-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <p className="font-medium">План не успевает за жизнью?</p>
            <p className="text-muted-foreground">
              ИИ посмотрит на факт выполнения и предложит правки — ты увидишь их до применения.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            {review.canMoveUndone && undone > 0 && <MoveUndoneButton week={review.week} count={undone} />}
            <Button asChild>
              <Link href="/replan">
                <Sparkles />
                Попросить ИИ скорректировать план
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Tile({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/8">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
      <dd className="mt-0.5 text-xs text-muted-foreground">{children}</dd>
    </div>
  );
}

function GoalReview({ goal, week }: { goal: GoalWeek; week: number }) {
  const { planned, metric, habit } = goal;
  return (
    <Card style={goalColorStyle(goal.order)} className="border-t-4 border-t-goal">
      <CardHeader className="gap-3">
        <div className="flex items-start justify-between gap-3">
          <Link href={`/goals/${goal.id}`} className="text-lg leading-snug font-semibold hover:underline">
            {goal.title}
          </Link>
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {planned.done} из {planned.total}
          </span>
        </div>
        <ProgressBar
          value={planned.total ? planned.done / planned.total : 0}
          size="sm"
          label={`Задачи недели ${week}: ${goal.title}`}
        />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {habit && (
            <span>
              {habit.title}:{" "}
              <span className="font-semibold text-foreground">
                {habit.done} из {habit.perWeek}
              </span>
            </span>
          )}
          {metric && (
            <span>
              Метрика:{" "}
              {metric.last === null ? (
                "замеров за неделю нет"
              ) : (
                <span className="font-semibold text-foreground">
                  {metric.first !== null && `${formatNumber(metric.first)} → `}
                  {formatNumber(metric.last)} {metric.unit}
                </span>
              )}{" "}
              · цель {formatNumber(metric.target)} {metric.unit}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
        <TaskList title="Не сделано" tasks={goal.undone} empty="всё сделано" />
        <TaskList title={`На неделе ${week + 1}`} tasks={goal.next} empty="задач нет" />
        {goal.moved.length > 0 && (
          <TaskList title="Перенесено дальше" tasks={goal.moved} withWeek className="sm:col-span-2" />
        )}
      </CardContent>
    </Card>
  );
}

function TaskList(props: {
  title: string;
  tasks: { id: string; title: string; week: number }[];
  empty?: string;
  withWeek?: boolean;
  className?: string;
}) {
  return (
    <section className={props.className}>
      <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{props.title}</h3>
      {props.tasks.length === 0 ? (
        <p className="text-muted-foreground">{props.empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {props.tasks.map((t) => (
            <li key={t.id} className="flex gap-2">
              <ArrowRight aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <span>
                {t.title}
                {props.withWeek && (
                  <span className="text-xs whitespace-nowrap text-muted-foreground"> · нед. {t.week}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
