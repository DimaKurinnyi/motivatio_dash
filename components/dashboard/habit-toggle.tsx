"use client";

import { useOptimistic, useState, useTransition } from "react";
import { logHabit } from "@/app/dashboard/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type Props = {
  goalId: string;
  date: string;
  done: boolean;
  label: string;
  meta?: string;
};

export function HabitToggle({ goalId, date, done, label, meta }: Props) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(done);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = `habit-${goalId}-${date}`;

  return (
    <div className={cn("flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/70", pending && "opacity-70")}>
      <Checkbox
        id={id}
        checked={optimisticDone}
        onCheckedChange={() =>
          startTransition(async () => {
            setOptimisticDone(!optimisticDone);
            const result = await logHabit(goalId, date);
            setError(result.error ?? null);
          })
        }
        className="mt-0.5 data-checked:border-goal data-checked:bg-goal"
      />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className={cn("text-sm leading-snug", optimisticDone && "text-muted-foreground line-through")}>{label}</span>
        {meta && <span className="mt-0.5 block text-xs text-muted-foreground">{meta}</span>}
        {error && <span className="block text-xs text-destructive">{error}</span>}
      </label>
    </div>
  );
}
