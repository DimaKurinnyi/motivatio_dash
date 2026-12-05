import { Suspense } from "react";
import { redirect } from "next/navigation";
import { RestoreVersionButton } from "@/components/versions/restore-version-button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { todayInTimeZone, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatDateKey } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { requireUserId } from "@/lib/session";
import { getTimeZone } from "@/lib/today";

const MAX_VERSIONS = 30;

export default function VersionsPage() {
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold">Версии плана</h1>
      <p className="mb-6 text-muted-foreground">
        Копия плана сохраняется перед заменой цели, корректировкой ИИ и перед тем, как начать заново. Любую можно
        вернуть — текущая версия при этом тоже уйдёт в архив.
      </p>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Versions />
      </Suspense>
    </>
  );
}

async function Versions() {
  const userId = await requireUserId();
  const [plans, timeZone] = await Promise.all([
    db.plan.findMany({
      where: { userId, status: { in: ["ACTIVE", "ARCHIVED"] } },
      orderBy: [{ archivedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
      take: MAX_VERSIONS,
      select: {
        id: true,
        status: true,
        startDate: true,
        archivedAt: true,
        archiveNote: true,
        goals: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            order: true,
            title: true,
            milestones: { select: { tasks: { select: { doneAt: true } } } },
          },
        },
      },
    }),
    getTimeZone(),
  ]);
  if (plans.length === 0) redirect("/onboarding");

  return (
    <ol className="flex flex-col gap-3">
      {plans.map((plan) => {
        const tasks = plan.goals.flatMap((g) => g.milestones.flatMap((m) => m.tasks));
        const done = tasks.filter((t) => t.doneAt).length;
        const active = plan.status === "ACTIVE";
        const when = plan.archivedAt ? formatDateKey(toDateKey(todayInTimeZone(timeZone, plan.archivedAt))) : null;
        return (
          <li
            key={plan.id}
            className={`flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 sm:flex-row sm:items-start sm:justify-between ${active ? "ring-2 ring-primary" : "ring-foreground/8"}`}
          >
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                {active ? <Badge>Текущая</Badge> : <span className="font-medium">{when}</span>}
                {plan.archiveNote && <span className="text-muted-foreground">{plan.archiveNote}</span>}
              </p>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {plan.goals.map((goal) => (
                  <li key={goal.id} style={goalColorStyle(goal.order)} className="flex items-center gap-2">
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-goal" />
                    <span className="truncate">{goal.title}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                старт {formatDateKey(toDateKey(plan.startDate))} · выполнено {done} из {tasks.length} задач
              </p>
            </div>
            {!active && <RestoreVersionButton planId={plan.id} label={when ?? "архив"} />}
          </li>
        );
      })}
    </ol>
  );
}
