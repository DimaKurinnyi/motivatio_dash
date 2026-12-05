import { cn } from "@/lib/utils";

/** Three rising bars, one per goal color. */
export function Logo({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("flex h-5 items-end gap-[3px] *:w-1.5 *:rounded-full", className)}>
      <span className="h-1/2 bg-(--goal-1)" />
      <span className="h-3/4 bg-(--goal-2)" />
      <span className="h-full bg-(--goal-3)" />
    </span>
  );
}
