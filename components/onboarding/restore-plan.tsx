"use client";

import { useState, useTransition } from "react";
import { History, Loader2 } from "lucide-react";
import { restorePreviousPlan } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { formatDateKey } from "@/lib/format";

type Props = { archivedOn: string; goals: string[] };

/** Shown while starting over: the plan sent to the archive can come back as it was. */
export function RestorePlan({ archivedOn, goals }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm">
        <p className="font-medium">Прежний план сохранён ({formatDateKey(archivedOn)})</p>
        <p className="text-muted-foreground">{goals.join(" · ")}</p>
        {error && <p className="text-destructive">{error}</p>}
      </div>
      <Button
        variant="outline"
        className="shrink-0"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await restorePreviousPlan();
            setError(result?.error ?? null);
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <History />}
        Вернуться к прежнему плану
      </Button>
    </div>
  );
}
