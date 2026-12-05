import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ReplanWizard } from "@/components/replan/replan-wizard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { loadReplanContext, planFingerprint, ReplanStateError } from "@/lib/ai/replan";
import { db } from "@/lib/db";
import { hasActivePlan } from "@/lib/plan";
import type { ProposalData } from "@/lib/replan";
import { requireUserId } from "@/lib/session";

export default function ReplanPage({ searchParams }: PageProps<"/replan">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Replan searchParams={searchParams} />
    </Suspense>
  );
}

async function Replan({ searchParams }: Pick<PageProps<"/replan">, "searchParams">) {
  const userId = await requireUserId();
  const { goal } = await searchParams;
  const [context, proposal] = await Promise.all([
    loadReplanContext(userId, null).catch((error) => {
      if (error instanceof ReplanStateError) return error;
      throw error;
    }),
    db.planProposal.findUnique({ where: { userId } }),
  ]);
  if (context instanceof ReplanStateError) {
    if (!(await hasActivePlan(userId))) redirect("/onboarding");
    return (
      <Alert>
        <AlertDescription>{context.message}</AlertDescription>
      </Alert>
    );
  }

  const { plan, fromWeek, scoped } = context;
  const goals = scoped.map(({ goal, tasks, facts }) => ({
    id: goal.id,
    order: goal.order,
    title: goal.title,
    done: tasks.filter((t) => t.doneAt).length,
    total: tasks.length,
    overdue: facts.overdue.length,
  }));

  const current = proposal?.planId === plan.id ? proposal : null;
  const stale =
    current !== null &&
    (current.fromWeek !== fromWeek ||
      current.fingerprint !== planFingerprint(plan.goals.filter((g) => !current.goalId || g.id === current.goalId)));
  const requested = typeof goal === "string" && goals.some((g) => g.id === goal) ? goal : null;

  return (
    <ReplanWizard
      goals={goals}
      currentWeek={fromWeek}
      initialScope={current?.goalId ?? requested}
      initialNote={current?.note ?? ""}
      initialProposal={current ? (current.data as unknown as ProposalData) : null}
      stale={stale}
    />
  );
}
