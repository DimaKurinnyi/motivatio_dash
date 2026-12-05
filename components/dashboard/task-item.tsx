"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { CalendarArrowUp, Check, MoreHorizontal, Pencil, Trash2, X } from "lucide-react";
import { deleteTask, moveTaskToNextWeek, toggleTask } from "@/app/dashboard/actions";
import { renamePlanItem } from "@/app/goals/actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PLAN_WEEKS } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Props = {
  id: string;
  title: string;
  week: number;
  done: boolean;
  /** Small text under the title, e.g. the goal or the week. */
  meta?: string;
};

export function TaskItem({ id, title, week, done, meta }: Props) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(done);
  const [shownTitle, setShownTitle] = useOptimistic(title);
  const [editing, setEditing] = useState(false);
  // The menu hands focus back to its button when it closes; renaming moves it to the field instead.
  const keepFocus = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ error?: string }>) {
    startTransition(async () => {
      const result = await action();
      setError(result.error ?? null);
    });
  }

  return (
    <li className={cn("group flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-muted/70", pending && "opacity-70")}>
      <Checkbox
        id={`task-${id}`}
        checked={optimisticDone}
        onCheckedChange={() =>
          run(async () => {
            setOptimisticDone(!optimisticDone);
            return toggleTask(id);
          })
        }
        className="mt-0.5 data-checked:border-goal data-checked:bg-goal"
      />
      {editing ? (
        <form
          className="-my-1 flex min-w-0 flex-1 items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            const next = String(new FormData(e.currentTarget).get("title") ?? "").trim();
            setEditing(false);
            if (next !== title) {
              run(async () => {
                setShownTitle(next);
                return renamePlanItem("task", id, next);
              });
            }
          }}
        >
          <Input
            ref={inputRef}
            name="title"
            defaultValue={shownTitle}
            autoFocus
            maxLength={200}
            aria-label="Название задачи"
            onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
            className="h-7 bg-background text-sm"
          />
          <Button type="submit" size="icon-sm" aria-label="Сохранить">
            <Check />
          </Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label="Отменить" onClick={() => setEditing(false)}>
            <X />
          </Button>
        </form>
      ) : (
        <label htmlFor={`task-${id}`} className="min-w-0 flex-1 cursor-pointer">
          <span className={cn("text-sm leading-snug", optimisticDone && "text-muted-foreground line-through")}>
            {shownTitle}
          </span>
          {meta && <span className="mt-0.5 block text-xs text-muted-foreground">{meta}</span>}
          {error && <span className="block text-xs text-destructive">{error}</span>}
        </label>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Действия с задачей"
            className="text-muted-foreground group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:hover)]:opacity-0"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(e) => {
            if (keepFocus.current) {
              e.preventDefault();
              inputRef.current?.focus();
            }
            keepFocus.current = false;
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              keepFocus.current = true;
              setEditing(true);
            }}
          >
            <Pencil />
            Переименовать
          </DropdownMenuItem>
          <DropdownMenuItem disabled={week >= PLAN_WEEKS} onSelect={() => run(() => moveTaskToNextWeek(id))}>
            <CalendarArrowUp />
            На следующую неделю
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              if (window.confirm(`Удалить задачу «${title}»?`)) run(() => deleteTask(id));
            }}
          >
            <Trash2 />
            Удалить
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
