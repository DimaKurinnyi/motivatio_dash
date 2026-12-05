"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  /** The weeks a new task may go to, first to last. */
  weeks: [number, number];
  /** Week selected at first; the first one if not given. */
  defaultWeek?: number;
  onAdd: (week: number, title: string) => Promise<{ error?: string }>;
};

/** A week and a title; adds a task to a month-stage. */
export function AddTaskForm({ weeks: [from, to], defaultWeek, onAdd }: Props) {
  const [title, setTitle] = useState("");
  const [week, setWeek] = useState(defaultWeek ?? from);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await onAdd(week, title);
            if (result.error) setError(result.error);
            else {
              setTitle("");
              setError(null);
            }
          });
        }}
      >
        <select
          value={week}
          onChange={(e) => setWeek(Number(e.target.value))}
          aria-label="Неделя"
          className="h-7 w-16 shrink-0 rounded-md border bg-background px-1 text-xs"
        >
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((w) => (
            <option key={w} value={w}>
              нед. {w}
            </option>
          ))}
        </select>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Новая задача"
          aria-label="Название новой задачи"
          maxLength={200}
          className="h-7 bg-background text-sm"
        />
        <Button
          type="submit"
          size="icon-sm"
          variant="outline"
          aria-label="Добавить задачу"
          disabled={pending || !title.trim()}
        >
          <Plus />
        </Button>
      </form>
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
