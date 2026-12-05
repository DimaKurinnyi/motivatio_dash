import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ReplaceWizard } from "@/components/goals/replace-wizard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { planPosition } from "@/lib/dates";
import { db } from "@/lib/db";
import { answersSchema } from "@/lib/onboarding";
import { freeWeeklyHours, type ReplacementDraft, type ReplacementQuestions } from "@/lib/replace";
import { requireUserId } from "@/lib/session";
import { getToday } from "@/lib/today";

export default function ReplaceGoalPage({ params }: PageProps<"/goals/[id]/replace">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <ReplaceGoal params={params} />
    </Suspense>
  );
}

async function ReplaceGoal({ params }: Pick<PageProps<"/goals/[id]/replace">, "params">) {
  const { id } = await params;
  const userId = await requireUserId();
  const [goal, replacement, today] = await Promise.all([
    db.goal.findFirst({
      where: { id, plan: { userId, status: "ACTIVE" } },
      select: {
        id: true,
        title: true,
        order: true,
        plan: {
          select: {
            startDate: true,
            weeklyHours: true,
            goals: { orderBy: { order: "asc" }, select: { id: true, title: true, weeklyHours: true } },
          },
        },
      },
    }),
    db.goalReplacement.findUnique({ where: { userId } }),
    getToday(),
  ]);
  if (!goal) notFound();

  const back = (
    <Link
      href={`/goals/${goal.id}`}
      className="mb-4 flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      {goal.title}
    </Link>
  );

  const position = planPosition(goal.plan.startDate, today);
  if (position.finished) {
    return (
      <>
        {back}
        <Alert>
          <AlertDescription>
            План уже завершён — цель в нём не заменить. Начни новый план в меню «Изменить цели» на дашборде.
          </AlertDescription>
        </Alert>
      </>
    );
  }

  const kept = goal.plan.goals.filter((g) => g.id !== goal.id);
  const own = replacement?.goalId === goal.id ? replacement : null;
  const answers = answersSchema.safeParse(own?.answers ?? {});

  return (
    <>
      {back}
      <ReplaceWizard
        goal={{ id: goal.id, title: goal.title, order: goal.order }}
        currentWeek={position.week}
        freeHours={freeWeeklyHours(goal.plan.weeklyHours, kept)}
        initialTitle={own?.title ?? ""}
        initialQuestions={(own?.questions as ReplacementQuestions | null) ?? null}
        initialAnswers={answers.success ? answers.data : {}}
        initialDraft={(own?.draft as ReplacementDraft | null) ?? null}
        otherGoalInProgress={
          replacement && !own ? (goal.plan.goals.find((g) => g.id === replacement.goalId)?.title ?? null) : null
        }
      />
    </>
  );
}
