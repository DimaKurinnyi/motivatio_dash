"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { addWorkout, deleteWorkout } from "@/app/health/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import { parseNumberInput, type WorkoutType, type WorkoutView } from "@/lib/health";
import { WORKOUT_TYPES, WORKOUT_TYPE_LABEL } from "@/lib/labels";

type Props = { date: string; workouts: WorkoutView[] };

/** The day's workouts, each removable, and a one-line form to add another. */
export function WorkoutList({ date, workouts }: Props) {
  return (
    <div className="flex flex-col gap-2">
      {workouts.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Тренировки за день">
          {workouts.map((workout) => (
            <WorkoutRow key={workout.id} workout={workout} />
          ))}
        </ul>
      )}
      <AddWorkoutForm date={date} />
    </div>
  );
}

function WorkoutRow({ workout }: { workout: WorkoutView }) {
  const [pending, startTransition] = useTransition();
  const label = WORKOUT_TYPE_LABEL[workout.type];
  return (
    <li className="flex items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-1.5 text-sm">
      <span>
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {" "}
          · {workout.minutes} мин
          {workout.caloriesOut !== null && <> · {formatNumber(workout.caloriesOut)} ккал</>}
          {workout.imported && <> · из «Здоровья»</>}
        </span>
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 text-muted-foreground"
        aria-label={`Удалить: ${label}, ${workout.minutes} мин`}
        disabled={pending}
        onClick={() => startTransition(async () => void (await deleteWorkout(workout.id)))}
      >
        {pending ? <Loader2 className="animate-spin" /> : <X />}
      </Button>
    </li>
  );
}

function AddWorkoutForm({ date }: { date: string }) {
  const [type, setType] = useState<WorkoutType>("RUN");
  const [minutes, setMinutes] = useState("");
  const [calories, setCalories] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        const mins = parseNumberInput(minutes);
        const kcal = parseNumberInput(calories);
        if (mins === null || Number.isNaN(mins)) return setError("Сколько минут?");
        if (Number.isNaN(kcal)) return setError("Калории: введи число");
        startTransition(async () => {
          const result = await addWorkout(date, { type, minutes: mins, caloriesOut: kcal });
          if (result.error) setError(result.error);
          else {
            setMinutes("");
            setCalories("");
            setError(null);
          }
        });
      }}
    >
      <div className="flex gap-2">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as WorkoutType)}
          aria-label="Вид тренировки"
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm"
        >
          {WORKOUT_TYPES.map((t) => (
            <option key={t} value={t}>
              {WORKOUT_TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <Input
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          inputMode="numeric"
          placeholder="мин"
          aria-label="Длительность, минут"
          className="w-16 bg-background"
        />
        <Input
          value={calories}
          onChange={(e) => setCalories(e.target.value)}
          inputMode="numeric"
          placeholder="ккал"
          aria-label="Сожжено калорий, если знаешь"
          title="Сожжено калорий — необязательно"
          className="w-18 bg-background"
        />
        <Button type="submit" variant="outline" size="icon" aria-label="Добавить тренировку" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        </Button>
      </div>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
