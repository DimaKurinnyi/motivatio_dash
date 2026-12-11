"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { saveHealthProfile, setBodyGoal } from "@/app/health/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ACTIVITY_LABEL, ACTIVITY_LEVELS, type ActivityLevel, type Sex } from "@/lib/body";
import { parseNumberInput } from "@/lib/health";
import { cn } from "@/lib/utils";

type Profile = { heightCm: number; birthYear: number; sex: Sex; activity: ActivityLevel } | null;
type GoalChoice = { id: string; title: string; unit: string; selected: boolean };

const SEX_LABEL: Record<Sex, string> = { MALE: "Мужской", FEMALE: "Женский" };

/** The profile behind the calorie target, and which goal (if any) is the body-weight one. */
export function HealthProfileForm({ profile, goals }: { profile: Profile; goals: GoalChoice[] }) {
  const [height, setHeight] = useState(profile ? String(profile.heightCm) : "");
  const [year, setYear] = useState(profile ? String(profile.birthYear) : "");
  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [activity, setActivity] = useState<ActivityLevel | "">(profile?.activity ?? "");
  const [saved, setSaved] = useState(profile !== null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const touch = () => setSaved(false);

  return (
    <div className="flex flex-col gap-5">
      {goals.length > 0 && <BodyGoalPicker goals={goals} />}
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const heightCm = parseNumberInput(height);
          const birthYear = parseNumberInput(year);
          if (heightCm === null || Number.isNaN(heightCm)) return setError("Укажи рост в сантиметрах");
          if (birthYear === null || Number.isNaN(birthYear)) return setError("Укажи год рождения");
          setError(null);
          startTransition(async () => {
            const result = await saveHealthProfile({ heightCm, birthYear, sex, activity: activity || null });
            if (result.error) setError(result.error);
            else setSaved(true);
          });
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            Рост, см
            <Input
              value={height}
              onChange={(e) => (setHeight(e.target.value), touch())}
              inputMode="numeric"
              placeholder="178"
              className="bg-background text-foreground"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm text-muted-foreground">
            Год рождения
            <Input
              value={year}
              onChange={(e) => (setYear(e.target.value), touch())}
              inputMode="numeric"
              placeholder="1994"
              className="bg-background text-foreground"
            />
          </label>
        </div>
        <fieldset className="flex flex-wrap items-center gap-1.5">
          <legend className="mb-1.5 text-sm text-muted-foreground">Пол</legend>
          {(["MALE", "FEMALE"] as const).map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={sex === value ? "default" : "outline"}
              aria-pressed={sex === value}
              onClick={() => (setSex(value), touch())}
            >
              {SEX_LABEL[value]}
            </Button>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 text-sm text-muted-foreground">
          Активность в обычный день, без тренировок
          <select
            value={activity}
            onChange={(e) => (setActivity(e.target.value as ActivityLevel), touch())}
            className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
          >
            <option value="" disabled>
              Выбери…
            </option>
            {ACTIVITY_LEVELS.map((level) => (
              <option key={level} value={level}>
                {ACTIVITY_LABEL[level]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between gap-2">
          <span className={cn("text-xs text-muted-foreground", error && "text-destructive")} role={error ? "alert" : undefined}>
            {error ?? "Нужно только для расчёта нормы калорий"}
          </span>
          <Button type="submit" size="sm" variant={saved ? "outline" : "default"} disabled={pending || saved}>
            {pending ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
            {saved ? "Сохранено" : "Сохранить"}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Which kg goal tracks body weight: guessed from the title, the user can change it. */
function BodyGoalPicker({ goals }: { goals: GoalChoice[] }) {
  const [selected, setSelected] = useState(goals.find((g) => g.selected)?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <label className="flex flex-col gap-1 text-sm text-muted-foreground">
      Цель по весу тела
      <span className="flex items-center gap-2">
        <select
          value={selected}
          disabled={pending}
          onChange={(e) => {
            const value = e.target.value;
            const previous = selected;
            setSelected(value);
            startTransition(async () => {
              const result = await setBodyGoal(value || null);
              if (result.error) {
                setError(result.error);
                setSelected(previous);
              } else setError(null);
            });
          }}
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm text-foreground"
        >
          <option value="">Нет — не считать калории</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
        {pending && <Loader2 className="size-4 animate-spin" />}
      </span>
      <span className={cn("text-xs", error && "text-destructive")}>
        {error ?? "Вес из дневника и замеры этой цели — одно и то же: внесённое в одном месте появится в другом."}
      </span>
    </label>
  );
}
