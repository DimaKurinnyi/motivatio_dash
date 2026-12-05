"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { logMetric } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { goalId: string; unit: string; today: string; minDate: string };

export function MetricLogForm({ goalId, unit, today, minDate }: Props) {
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        const number = Number(value.replace(",", "."));
        if (value.trim() === "" || !Number.isFinite(number)) {
          setError("Введи число");
          return;
        }
        startTransition(async () => {
          const result = await logMetric(goalId, number, date);
          if (result.error) setError(result.error);
          else {
            setValue("");
            setError(null);
          }
        });
      }}
    >
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            inputMode="decimal"
            placeholder="Значение"
            aria-label={`Значение, ${unit}`}
            className="pr-10"
          />
          <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">
            {unit}
          </span>
        </div>
        <Input
          type="date"
          value={date}
          min={minDate}
          max={today}
          onChange={(e) => setDate(e.target.value)}
          aria-label="Дата"
          className="w-36"
        />
        <Button type="submit" variant="outline" size="icon" aria-label="Записать значение" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />}
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </form>
  );
}
