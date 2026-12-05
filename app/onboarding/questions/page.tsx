import { Suspense } from "react";
import { redirect } from "next/navigation";
import { OnboardingSteps } from "@/components/onboarding/steps";
import { QuestionsWizard } from "@/components/onboarding/questions-wizard";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { answersSchema, GOAL_COUNT, type StoredFollowUp, type StoredQuestions } from "@/lib/onboarding";
import { hasActivePlan } from "@/lib/plan";
import { requireUserId } from "@/lib/session";

export default function OnboardingQuestionsPage() {
  return (
    <>
      <OnboardingSteps current={2} />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <QuestionsStep />
      </Suspense>
    </>
  );
}

async function QuestionsStep() {
  const userId = await requireUserId();
  if (await hasActivePlan(userId)) redirect("/dashboard");
  const onboarding = await db.onboarding.findUnique({ where: { userId } });
  if (!onboarding || onboarding.goals.length !== GOAL_COUNT) redirect("/onboarding");

  const answers = answersSchema.safeParse(onboarding.answers ?? {});
  return (
    <QuestionsWizard
      goals={onboarding.goals}
      initialQuestions={(onboarding.questions as StoredQuestions | null) ?? null}
      initialAnswers={answers.success ? answers.data : {}}
      initialFollowUps={(onboarding.followUps as StoredFollowUp[] | null) ?? null}
    />
  );
}
