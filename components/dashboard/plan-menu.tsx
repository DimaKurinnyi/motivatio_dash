"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ChevronDown, GitBranch, History, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { restorePreviousPlan, startOver } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDateKey } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";

type Props = {
  goals: { id: string; order: number; title: string }[];
  previousPlan: { archivedOn: string; goals: string[] } | null;
};

/** Changing the plan as a whole: replace one goal, correct it with AI, start over, or go back a version. */
export function PlanMenu({ goals, previousPlan }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirmStartOver() {
    const ok = window.confirm(
      "Начать заново?\n\nТекущий план уйдёт в архив. Ты снова пройдёшь вопросы и получишь новый план на 6 месяцев. " +
        "Нынешние цели и ответы про график подставятся — их можно поменять.\n\n" +
        "Пока новый план не принят, к текущему можно вернуться.",
    );
    if (ok) startTransition(() => startOver());
  }

  function confirmRestore() {
    if (!previousPlan) return;
    const ok = window.confirm(
      `Вернуть версию плана от ${formatDateKey(previousPlan.archivedOn)}?\n\n` +
        `Цели в ней:\n${previousPlan.goals.map((g) => `• ${g}`).join("\n")}\n\n` +
        "Текущая версия уйдёт в архив вместе со своими отметками — к ней можно будет вернуться так же.",
    );
    if (!ok) return;
    startTransition(async () => {
      const result = await restorePreviousPlan();
      setError(result?.error ?? null);
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Изменить цели
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Заменить одну цель</DropdownMenuLabel>
          {goals.map((goal) => (
            <DropdownMenuItem key={goal.id} asChild>
              <Link href={`/goals/${goal.id}/replace`} style={goalColorStyle(goal.order)}>
                <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-goal" />
                <span className="truncate">{goal.title}</span>
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/replan">
              <Sparkles />
              Скорректировать план с ИИ
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {previousPlan && (
            <DropdownMenuItem onSelect={confirmRestore}>
              <History />
              Вернуть прошлую версию плана
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild>
            <Link href="/versions">
              <GitBranch />
              Все версии плана
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={confirmStartOver}>
            <RotateCcw />
            Начать заново все три…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
