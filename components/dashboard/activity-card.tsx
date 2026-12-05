import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ActivityHeatmap } from "@/components/dashboard/activity-heatmap";
import { JournalForm } from "@/components/journal/journal-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardView } from "@/lib/dashboard";
import { plural } from "@/lib/format";

/** Which days had at least one action, over the plan's 26 weeks. */
export function ActivityCard({ view }: { view: DashboardView }) {
  const past = view.heatmap.flat().filter((cell) => !cell.future);
  const active = past.filter((cell) => cell.count > 0).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Активность</CardTitle>
        <CardDescription>
          {active} {plural(active, ["день", "дня", "дней"])} с делами из {past.length} · рекорд серии {view.streak.best}{" "}
          {plural(view.streak.best, ["день", "дня", "дней"])}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ActivityHeatmap weeks={view.heatmap} />
      </CardContent>
    </Card>
  );
}

/** Today's journal entry, right on the dashboard. */
export function JournalCard({ view }: { view: DashboardView }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-baseline justify-between gap-2">
        <CardTitle className="text-lg font-semibold">Журнал</CardTitle>
        <Link href="/journal" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          Все записи
          <ArrowRight className="size-4" />
        </Link>
      </CardHeader>
      <CardContent>
        <JournalForm text={view.journalToday?.text ?? ""} mood={view.journalToday?.mood ?? null} compact />
      </CardContent>
    </Card>
  );
}
