"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { saveHealthDay } from "@/app/health/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseNumberInput, type HealthValues } from "@/lib/health";
import { ENERGY_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type NumberField = Exclude<keyof HealthValues, "energy">;

const FIELDS: { key: NumberField; label: string; unit: string; placeholder: string; decimal: boolean }[] = [
  { key: "caloriesIn", label: "Съедено", unit: "ккал", placeholder: "2000", decimal: false },
  { key: "steps", label: "Шаги", unit: "шагов", placeholder: "8000", decimal: false },
  { key: "sleepHours", label: "Сон", unit: "ч", placeholder: "7,5", decimal: true },
  { key: "weight", label: "Вес", unit: "кг", placeholder: "75,4", decimal: true },
];

type Texts = Record<NumberField, string>;

const toTexts = (values: HealthValues): Texts =>
  Object.fromEntries(
    FIELDS.map(({ key }) => [key, values[key] === null ? "" : String(values[key]).replace(".", ",")]),
  ) as Texts;

type Props = { date: string; values: HealthValues };

/** The day's check-in: calories eaten, steps, sleep, weight and a 1–5 energy mark. Any field may stay empty. */
export function HealthDayForm({ date, values }: Props) {
  const [texts, setTexts] = useState(() => toTexts(values));
  const [energy, setEnergy] = useState(values.energy);
  const [saved, setSaved] = useState(() => ({ texts: toTexts(values), energy: values.energy }));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = energy !== saved.energy || FIELDS.some(({ key }) => texts[key].trim() !== saved.texts[key]);
  const hasSaved = saved.energy !== null || FIELDS.some(({ key }) => saved.texts[key] !== "");

  function save() {
    const parsed = { energy } as HealthValues;
    for (const { key, label } of FIELDS) {
      const value = parseNumberInput(texts[key]);
      if (Number.isNaN(value)) {
        setError(`${label}: введи число`);
        return;
      }
      parsed[key] = value;
    }
    setError(null);
    startTransition(async () => {
      const result = await saveHealthDay(date, parsed);
      if (result.error) setError(result.error);
      else {
        const normalized = toTexts(parsed);
        setTexts(normalized);
        setSaved({ texts: normalized, energy });
      }
    });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        {FIELDS.map(({ key, label, unit, placeholder, decimal }) => (
          <label key={key} className="flex flex-col gap-1 text-sm text-muted-foreground">
            {label}
            <span className="relative">
              <Input
                value={texts[key]}
                onChange={(e) => setTexts({ ...texts, [key]: e.target.value })}
                inputMode={decimal ? "decimal" : "numeric"}
                placeholder={placeholder}
                className="bg-background pr-14 text-foreground"
              />
              <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs">{unit}</span>
            </span>
          </label>
        ))}
      </div>
      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="mb-1.5 text-sm text-muted-foreground">Энергия</legend>
        {ENERGY_LABELS.map((label, i) => {
          const value = i + 1;
          return (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={energy === value ? "default" : "outline"}
              aria-pressed={energy === value}
              aria-label={`${value} — ${label}`}
              title={label}
              className="w-9 tabular-nums"
              onClick={() => setEnergy(energy === value ? null : value)}
            >
              {value}
            </Button>
          );
        })}
        <span className="ml-1 text-xs text-muted-foreground">
          {energy ? ENERGY_LABELS[energy - 1] : "1 — без сил, 5 — полон сил"}
        </span>
      </fieldset>
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-xs text-muted-foreground", error && "text-destructive")} role={error ? "alert" : undefined}>
          {error ?? "Заполняй что знаешь, остальное можно пропустить"}
        </span>
        <Button type="submit" size="sm" variant={dirty ? "default" : "outline"} disabled={pending || !dirty}>
          {pending ? <Loader2 className="animate-spin" /> : !dirty && hasSaved ? <Check /> : null}
          {!dirty && hasSaved ? "Сохранено" : "Сохранить"}
        </Button>
      </div>
    </form>
  );
}
