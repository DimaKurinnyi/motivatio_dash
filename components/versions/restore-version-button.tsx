"use client";

import { useState, useTransition } from "react";
import { History, Loader2 } from "lucide-react";
import { restorePlanVersion } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";

export function RestoreVersionButton({ planId, label }: { planId: string; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => {
          const ok = window.confirm(
            `Вернуть версию «${label}»?\n\nТекущая версия уйдёт в архив вместе со своими отметками — к ней можно будет вернуться так же.`,
          );
          if (ok) {
            startTransition(async () => {
              const result = await restorePlanVersion(planId);
              setError(result?.error ?? null);
            });
          }
        }}
      >
        {pending ? <Loader2 className="animate-spin" /> : <History />}
        Вернуть
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
