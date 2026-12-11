import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ActivityCard, JournalCard } from "@/components/dashboard/activity-card";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { GoalCard } from "@/components/dashboard/goal-cards";
import { CalorieSection, HealthCard } from "@/components/dashboard/health-card";
import { TodayBlock } from "@/components/dashboard/today-block";
import { Skeleton } from "@/components/ui/skeleton";
import { getDashboard } from "@/lib/dashboard";
import { requireUserId } from "@/lib/session";

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const userId = await requireUserId();
  const view = await getDashboard(userId);
  if (!view) redirect("/onboarding");

  return (
    <div className="flex flex-col gap-6">
      <DashboardHeader view={view} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-6">
          <TodayBlock view={view} />
          <CalorieSection userId={userId} today={view.today} />
          <HealthCard userId={userId} today={view.today} />
          <ActivityCard view={view} />
          <JournalCard view={view} />
        </div>
        <div className="flex flex-col gap-6">
          {view.goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} view={view} />
          ))}
        </div>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-72 w-full rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[5fr_7fr]">
        <Skeleton className="h-[32rem] rounded-xl" />
        <div className="flex flex-col gap-6">
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
