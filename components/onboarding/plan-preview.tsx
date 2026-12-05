"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Loader2, RefreshCw, X } from "lucide-react";
import { acceptPlan, addDraftTask, deleteDraftTask, renameDraftItem } from "@/app/onboarding/actions";
import { AddTaskForm } from "@/components/add-task-form";
import { EditableText } from "@/components/editable-text";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { GoalType } from "@/generated/prisma/enums";
import { MONTH_WEEKS } from "@/lib/dates";
import { postJson } from "@/lib/fetch-json";
import { GOAL_TYPE_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type PreviewTask = { id: string; week: number; title: string };
export type PreviewMilestone = { id: string; month: number; title: string; tasks: PreviewTask[] };
export type PreviewGoal = {
  id: string;
  title: string;
  type: GoalType;
  successCriteria: string;
  assumptions: string[];
  metric: { unit: string; start: number; target: number } | null;
  habit: { title: string; perWeek: number } | null;
  milestones: PreviewMilestone[];
};

type Props = { planId: string; weeklyHours: number; goals: PreviewGoal[] };

export function PlanPreview({ planId, weeklyHours, goals }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [accepting, startAccepting] = useTransition();

  async function regenerate() {
    if (!window.confirm("Пересобрать план целиком? Правки в этом черновике пропадут.")) return;
    setRegenerating(true);
    setError(null);
    const result = await postJson<{ followUps: unknown[] } | { planId: string }>("/api/ai/plan");
    setRegenerating(false);
    if (!result.ok) setError(result.error);
    else if ("followUps" in result.data) router.push("/onboarding/questions");
    else router.refresh();
  }

  function accept() {
    setError(null);
    startAccepting(async () => {
      const result = await acceptPlan(planId);
      if (result?.error) setError(result.error);
    });
  }

  const busy = regenerating || accepting;

  return (
    <div className="flex flex-col gap-6 pb-24">
      <p className="text-sm text-muted-foreground">Нагрузка: до {weeklyHours} ч в неделю на все цели.</p>

      {goals.map((goal) => (
        <GoalPreview key={goal.id} goal={goal} />
      ))}

      <div className="fixed inset-x-0 bottom-0 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-3">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" asChild>
              <Link href="/onboarding/questions">
                <ArrowLeft />
                Изменить ответы
              </Link>
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={regenerate} disabled={busy}>
                {regenerating ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                {regenerating ? "Пересобираю…" : "Пересобрать план"}
              </Button>
              <Button onClick={accept} disabled={busy}>
                {accepting ? <Loader2 className="animate-spin" /> : <Check />}
                Принять план
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function GoalPreview({ goal }: { goal: PreviewGoal }) {
  return (
    <Card>
      <CardHeader className="gap-2">
        <Badge variant="secondary" className="w-fit">
          {GOAL_TYPE_LABEL[goal.type]}
        </Badge>
        <EditableText
          value={goal.title}
          onSave={(title) => renameDraftItem("goal", goal.id, title)}
          aria-label="Название цели"
          className="text-lg font-semibold"
        />
        <dl className="grid gap-1 px-1 text-sm">
          <div>
            <dt className="inline text-muted-foreground">Критерий успеха: </dt>
            <dd className="inline">{goal.successCriteria}</dd>
          </div>
          {goal.metric && (
            <div>
              <dt className="inline text-muted-foreground">Метрика: </dt>
              <dd className="inline">
                {goal.metric.start} → {goal.metric.target} {goal.metric.unit}
              </dd>
            </div>
          )}
          {goal.habit && (
            <div>
              <dt className="inline text-muted-foreground">Привычка: </dt>
              <dd className="inline">
                {goal.habit.title}, {goal.habit.perWeek} раз в неделю
              </dd>
            </div>
          )}
        </dl>
        {goal.assumptions.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-sm dark:border-amber-500/30 dark:bg-amber-950/30">
            {goal.assumptions.map((assumption) => (
              <li key={assumption} className="flex gap-2">
                <Badge variant="outline" className="shrink-0 border-amber-400 text-amber-800 dark:text-amber-300">
                  допущение
                </Badge>
                {assumption}
              </li>
            ))}
          </ul>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {goal.milestones.map((milestone) => (
          <MilestonePreview key={milestone.id} milestone={milestone} />
        ))}
      </CardContent>
    </Card>
  );
}

function MilestonePreview({ milestone }: { milestone: PreviewMilestone }) {
  const [open, setOpen] = useState(milestone.month === 1);
  const [from, to] = MONTH_WEEKS[milestone.month - 1] ?? [1, 26];
  return (
    <div className="rounded-lg border">
      <div className="flex items-center gap-2 px-2 py-1.5">
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? "Свернуть задачи" : "Показать задачи"}
        >
          <ChevronRight className={cn("transition-transform", open && "rotate-90")} />
        </Button>
        <span className="w-16 shrink-0 text-xs text-muted-foreground">Месяц {milestone.month}</span>
        <EditableText
          value={milestone.title}
          onSave={(title) => renameDraftItem("milestone", milestone.id, title)}
          aria-label={`Этап месяца ${milestone.month}`}
          className="font-medium"
        />
        <span className="shrink-0 text-xs text-muted-foreground">{milestone.tasks.length} задач</span>
      </div>
      {open && (
        <ul className="flex flex-col gap-1 border-t px-3 py-2">
          {milestone.tasks.map((task) => (
            <TaskPreview key={task.id} task={task} />
          ))}
          <li className="mt-1">
            <AddTaskForm weeks={[from, to]} onAdd={(week, title) => addDraftTask(milestone.id, week, title)} />
          </li>
        </ul>
      )}
    </div>
  );
}

function TaskPreview({ task }: { task: PreviewTask }) {
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex items-center gap-2 text-sm">
      <span className="w-14 shrink-0 text-xs text-muted-foreground">Нед. {task.week}</span>
      <EditableText
        value={task.title}
        onSave={(title) => renameDraftItem("task", task.id, title)}
        aria-label={`Задача недели ${task.week}`}
      />
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Удалить задачу"
        disabled={pending}
        onClick={() => startTransition(async () => void (await deleteDraftTask(task.id)))}
      >
        <X />
      </Button>
    </li>
  );
}
