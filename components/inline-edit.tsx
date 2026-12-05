"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onSave: (value: string) => Promise<{ error?: string }>;
  /** What is being renamed, for the button and field labels: «цель», «этап». */
  label: string;
  /** The element the value is shown in. */
  as?: "h1" | "p";
  /** Shown before the value, outside the field: «Результат месяца:». */
  prefix?: React.ReactNode;
  className?: string;
  textClassName?: string;
  inputClassName?: string;
};

/** Text with a pencil button; the button turns it into a field that saves on Enter or ✓. */
export function InlineEdit({
  value,
  onSave,
  label,
  as: Tag = "p",
  prefix,
  className,
  textClassName,
  inputClassName,
}: Props) {
  const [shown, setShown] = useOptimistic(value);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: string) {
    next = next.trim();
    setEditing(false);
    if (next === value) return;
    startTransition(async () => {
      setShown(next);
      const result = await onSave(next);
      setError(result.error ?? null);
    });
  }

  if (editing) {
    return (
      <form
        className={cn("flex w-full items-center gap-1.5", className)}
        onSubmit={(e) => {
          e.preventDefault();
          save(String(new FormData(e.currentTarget).get("title") ?? ""));
        }}
      >
        <Input
          name="title"
          defaultValue={shown}
          autoFocus
          maxLength={200}
          aria-label={`Название: ${label}`}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          className={cn("bg-background", inputClassName)}
        />
        <Button type="submit" size="icon-sm" aria-label="Сохранить">
          <Check />
        </Button>
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Отменить" onClick={() => setEditing(false)}>
          <X />
        </Button>
      </form>
    );
  }

  return (
    <div className={cn("group/edit flex min-w-0 items-start gap-1", pending && "opacity-60", className)}>
      <div className="min-w-0">
        <Tag className={textClassName}>
          {prefix}
          {shown}
        </Tag>
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={`Переименовать: ${label}`}
        title="Переименовать"
        onClick={() => setEditing(true)}
        className="mt-0.5 text-muted-foreground group-hover/edit:opacity-100 focus-visible:opacity-100 [@media(hover:hover)]:opacity-0"
      >
        <Pencil />
      </Button>
    </div>
  );
}
