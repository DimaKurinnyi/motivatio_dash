import { Suspense } from "react";
import { redirect } from "next/navigation";
import { OnboardingSteps } from "@/components/onboarding/steps";
import { PlanPreview, type PreviewGoal } from "@/components/onboarding/plan-preview";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { hasActivePlan } from "@/lib/plan";
import { requireUserId } from "@/lib/session";

export default function OnboardingPreviewPage() {
  return (
    <>
      <OnboardingSteps current={3} />
      <h1 className="text-2xl font-semibold">Твой план на 6 месяцев</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        Проверь и поправь названия целей, этапов и задач — правки сохраняются сразу. Когда всё устроит, прими план:
        отсчёт 26 недель начнётся сегодня.
      </p>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <PreviewStep />
      </Suspense>
    </>
  );
}

async function PreviewStep() {
  const userId = await requireUserId();
  if (await hasActivePlan(userId)) redirect("/dashboard");

  const plan = await db.plan.findFirst({
    where: { userId, status: "DRAFT" },
    orderBy: { createdAt: "desc" },
    include: {
      goals: {
        orderBy: { order: "asc" },
        include: {
          milestones: {
            orderBy: { month: "asc" },
            include: { tasks: { orderBy: [{ week: "asc" }, { id: "asc" }] } },
          },
        },
      },
    },
  });
  if (!plan) redirect("/onboarding/questions");

  const goals: PreviewGoal[] = plan.goals.map((goal) => ({
    id: goal.id,
    title: goal.title,
    type: goal.type,
    successCriteria: goal.successCriteria,
    assumptions: goal.assumptions,
    metric:
      goal.metricStart !== null && goal.metricTarget !== null
        ? { unit: goal.metricUnit ?? "", start: goal.metricStart, target: goal.metricTarget }
        : null,
    habit: goal.habitTitle ? { title: goal.habitTitle, perWeek: goal.habitPerWeek ?? 0 } : null,
    milestones: goal.milestones.map((m) => ({
      id: m.id,
      month: m.month,
      title: m.title,
      tasks: m.tasks.map((t) => ({ id: t.id, week: t.week, title: t.title })),
    })),
  }));

  return <PlanPreview planId={plan.id} weeklyHours={plan.weeklyHours} goals={goals} />;
}
