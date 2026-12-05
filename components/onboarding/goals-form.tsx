"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { saveGoals, type GoalsFormState } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { GOAL_COUNT, GOAL_MAX_LENGTH, GOAL_MIN_LENGTH } from "@/lib/onboarding";
import { cn } from "@/lib/utils";

const PLACEHOLDERS = ["Выучить основы электроники", "Сбросить 10 кг", "Бегать 3 раза в неделю"];

export function GoalsForm({ initialGoals }: { initialGoals: string[] }) {
  const [state, action, pending] = useActionState<GoalsFormState, FormData>(saveGoals, {});
  const [goals, setGoals] = useState(() => Array.from({ length: GOAL_COUNT }, (_, i) => initialGoals[i] ?? ""));

  return (
    <form action={action} className="flex flex-col gap-5">
      {goals.map((goal, i) => {
        const length = goal.trim().length;
        const error = state.errors?.[i];
        return (
          <div key={i} className="flex flex-col gap-2">
            <Label htmlFor={`goal${i}`}>Цель {i + 1}</Label>
            <Textarea
              id={`goal${i}`}
              name={`goal${i}`}
              value={goal}
              onChange={(e) => setGoals((prev) => prev.map((g, j) => (j === i ? e.target.value : g)))}
              placeholder={PLACEHOLDERS[i]}
              maxLength={GOAL_MAX_LENGTH}
              rows={2}
              required
              aria-invalid={Boolean(error)}
              className="bg-background"
            />
            <div className="flex justify-between text-xs">
              <span className="text-destructive">{error}</span>
              <span className={cn("text-muted-foreground", length > 0 && length < GOAL_MIN_LENGTH && "text-destructive")}>
                {length}/{GOAL_MAX_LENGTH}
              </span>
            </div>
          </div>
        );
      })}
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Далее
          <ArrowRight />
        </Button>
      </div>
    </form>
  );
}
