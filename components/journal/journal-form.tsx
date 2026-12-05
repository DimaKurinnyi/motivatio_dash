"use client";

import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { saveJournal } from "@/app/journal/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { JOURNAL_MAX_LENGTH, MOOD_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Props = { text: string; mood: number | null; compact?: boolean };

/** Today's journal entry: a few lines and an optional 1–5 mark for the day. */
export function JournalForm({ text: initialText, mood: initialMood, compact = false }: Props) {
  const [text, setText] = useState(initialText);
  const [mood, setMood] = useState(initialMood);
  const [saved, setSaved] = useState({ text: initialText, mood: initialMood });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = text.trim() !== saved.text || mood !== saved.mood;

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await saveJournal(text, mood);
      if (result.error) setError(result.error);
      else setSaved({ text: text.trim(), mood });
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
      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="mb-1.5 text-sm text-muted-foreground">Как прошёл день?</legend>
        {MOOD_LABELS.map((label, i) => {
          const value = i + 1;
          return (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={mood === value ? "default" : "outline"}
              aria-pressed={mood === value}
              aria-label={`${value} — ${label}`}
              title={label}
              className="w-9 tabular-nums"
              onClick={() => setMood(mood === value ? null : value)}
            >
              {value}
            </Button>
          );
        })}
        <span className="ml-1 text-xs text-muted-foreground">
          {mood ? MOOD_LABELS[mood - 1] : "1 — тяжёлый, 5 — отличный"}
        </span>
      </fieldset>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Что получилось, что мешало, что заметил"
        maxLength={JOURNAL_MAX_LENGTH}
        rows={compact ? 2 : 4}
        aria-label="Запись в журнал за сегодня"
        className="bg-background"
      />
      <div className="flex items-center justify-between gap-2">
        <span className={cn("text-xs text-muted-foreground", error && "text-destructive")}>
          {error ?? `${text.trim().length}/${JOURNAL_MAX_LENGTH}`}
        </span>
        <Button type="submit" size="sm" variant={dirty ? "default" : "outline"} disabled={pending || !dirty}>
          {pending ? <Loader2 className="animate-spin" /> : !dirty && (saved.text || saved.mood) ? <Check /> : null}
          {!dirty && (saved.text || saved.mood) ? "Сохранено" : "Сохранить"}
        </Button>
      </div>
    </form>
  );
}
