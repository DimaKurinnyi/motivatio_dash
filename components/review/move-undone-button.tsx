"use client";

import { useState, useTransition } from "react";
import { CalendarArrowUp, Loader2 } from "lucide-react";
import { moveUndoneToNextWeek } from "@/app/review/actions";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/format";

export function MoveUndoneButton({ week, count }: { week: number; count: number }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await moveUndoneToNextWeek(week);
            setMessage(result.error ?? null);
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <CalendarArrowUp />}
        Перенести {count} {plural(count, ["невыполненную", "невыполненные", "невыполненных"])} на неделю {week + 1}
      </Button>
      {message && <p className="text-xs text-destructive">{message}</p>}
    </div>
  );
}
