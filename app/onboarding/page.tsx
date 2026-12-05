import { Suspense } from "react";
import { redirect } from "next/navigation";
import { GoalsForm } from "@/components/onboarding/goals-form";
import { RestorePlan } from "@/components/onboarding/restore-plan";
import { OnboardingSteps } from "@/components/onboarding/steps";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { hasActivePlan, latestArchivedPlan } from "@/lib/plan";
import { requireUserId } from "@/lib/session";

export default function OnboardingGoalsPage() {
  return (
    <>
      <OnboardingSteps current={1} />
      <h1 className="text-2xl font-semibold">Какие три цели ты хочешь достичь за 6 месяцев?</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        Пиши своими словами: «выучить основы электроники», «сбросить 10 кг», «бегать 3 раза в неделю».
      </p>
      <Suspense fallback={<Skeleton className="h-72 w-full" />}>
        <GoalsStep />
      </Suspense>
    </>
  );
}

async function GoalsStep() {
  const userId = await requireUserId();
  if (await hasActivePlan(userId)) redirect("/dashboard");
  const [onboarding, previous] = await Promise.all([
    db.onboarding.findUnique({ where: { userId }, select: { goals: true } }),
    latestArchivedPlan(userId),
  ]);
  return (
    <>
      {previous && <RestorePlan archivedOn={previous.archivedOn} goals={previous.goals} />}
      <GoalsForm initialGoals={onboarding?.goals ?? []} />
    </>
  );
}
