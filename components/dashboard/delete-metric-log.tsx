"use client";

import { useTransition } from "react";
import { X } from "lucide-react";
import { deleteMetricLog } from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";

export function DeleteMetricLog({ logId }: { logId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label="Удалить запись"
      disabled={pending}
      onClick={() => startTransition(async () => void (await deleteMetricLog(logId)))}
    >
      <X />
    </Button>
  );
}
