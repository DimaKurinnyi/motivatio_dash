"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";

type Props = {
  value: string;
  onSave: (value: string) => Promise<{ error?: string }>;
  className?: string;
  "aria-label": string;
};

/** Text that edits in place and saves on blur or Enter. */
export function EditableText({ value, onSave, className, ...props }: Props) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    const next = draft.trim();
    if (next === saved) return;
    startTransition(async () => {
      const result = await onSave(next);
      if (result.error) {
        setError(result.error);
        setDraft(saved);
      } else {
        setError(null);
        setSaved(next);
      }
    });
  }

  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setDraft(saved);
            e.currentTarget.blur();
          }
        }}
        maxLength={200}
        aria-label={props["aria-label"]}
        aria-invalid={Boolean(error)}
        className={cn(
          "w-full min-w-0 rounded-md border border-transparent bg-transparent px-1 py-0.5 outline-none hover:border-border focus:border-ring focus:bg-background",
          pending && "opacity-60",
          className,
        )}
      />
      {error && <span className="px-1 text-xs text-destructive">{error}</span>}
    </span>
  );
}
