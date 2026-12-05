"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Loader2, Minus, Plus, Sparkles } from "lucide-react";
import { applyProposal, discardProposal } from "@/app/replan/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PLAN_WEEKS } from "@/lib/dates";
import { postJson } from "@/lib/fetch-json";
import { plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { changeCount, type GoalProposal, type ProposalData } from "@/lib/replan";
import { cn } from "@/lib/utils";

type GoalSummary = { id: string; order: number; title: string; done: number; total: number; overdue: number };

type Props = {
  goals: GoalSummary[];
  currentWeek: number;
  /** A goal id, or null for the whole plan. */
  initialScope: string | null;
  initialNote: string;
  initialProposal: ProposalData | null;
  /** The saved proposal was made before the tasks changed or a new week began. */
  stale: boolean;
};

const NOTE_MAX_LENGTH = 500;
const tasks = (n: number) => `${n} ${plural(n, ["задача", "задачи", "задач"])}`;

/** Ask the AI to correct the rest of the plan from what was done, review its changes, apply them. */
export function ReplanWizard({
  goals,
  currentWeek,
  initialScope,
  initialNote,
  initialProposal,
  stale: initialStale,
}: Props) {
  const [scope, setScope] = useState<string | null>(initialScope);
  const [note, setNote] = useState(initialNote);
  const [proposal, setProposal] = useState(initialProposal);
  const [stale, setStale] = useState(initialStale);
  const [step, setStep] = useState<"ask" | "review">(initialProposal ? "review" : "ask");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function ask() {
    setGenerating(true);
    setError(null);
    const result = await postJson<{ proposal: ProposalData }>("/api/ai/replan", {
      goalId: scope,
      note: note.trim() || null,
    });
    setGenerating(false);
    if (!result.ok) return setError(result.error);
    setProposal(result.data.proposal);
    setStale(false);
    setStep("review");
    window.scrollTo({ top: 0 });
  }

  function apply() {
    const ok = window.confirm(
      "Применить правки?\n\nНевыполненные задачи заменятся предложенными, выполненные останутся на месте. " +
        "Текущая версия плана сохранится — её можно вернуть в списке версий.",
    );
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await applyProposal();
      if (result?.error) {
        setError(result.error);
        setStale(true);
      }
    });
  }

  function discard() {
    startTransition(async () => {
      await discardProposal();
      setProposal(null);
      setStep("ask");
    });
  }

  const busy = pending || generating;
  const weeksLeft = PLAN_WEEKS - currentWeek + 1;

  if (generating) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <Sparkles className="size-8 animate-pulse" />
          <p className="font-medium">
            ИИ смотрит, что сделано, и перестраивает недели {currentWeek}–{PLAN_WEEKS}…
          </p>
          <p className="text-sm text-muted-foreground">Обычно это занимает до минуты. Не закрывай вкладку.</p>
        </CardContent>
      </Card>
    );
  }

  if (step === "ask" || !proposal) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-semibold">Скорректировать план с ИИ</h1>
          <p className="mt-2 text-muted-foreground">
            ИИ посмотрит, что сделано и что просрочено, и предложит, как перестроить оставшиеся {weeksLeft}{" "}
            {plural(weeksLeft, ["неделю", "недели", "недель"])}. Ты увидишь все изменения до того, как они попадут в
            план. Выполненные задачи останутся на месте, а текущая версия плана сохранится.
          </p>
        </div>
        <Card>
          <CardContent className="flex flex-col gap-5 py-2">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Что пересобрать</legend>
              <ScopeOption
                checked={scope === null}
                onSelect={() => setScope(null)}
                title="Весь план"
                meta="все три цели"
              />
              {goals.map((goal) => (
                <ScopeOption
                  key={goal.id}
                  checked={scope === goal.id}
                  onSelect={() => setScope(goal.id)}
                  title={goal.title}
                  meta={`сделано ${goal.done} из ${goal.total}${goal.overdue ? ` · просрочено ${goal.overdue}` : ""}`}
                  order={goal.order}
                />
              ))}
            </fieldset>
            <div className="flex flex-col gap-2">
              <Label htmlFor="replan-note">Что мешало или что хочешь поменять? (необязательно)</Label>
              <Textarea
                id="replan-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={NOTE_MAX_LENGTH}
                rows={3}
                placeholder="Например: до конца месяца завал на работе — давай легче; по бегу хочу больше длинных пробежек"
                className="bg-background"
              />
            </div>
          </CardContent>
        </Card>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="flex justify-between gap-2">
          <Button variant="ghost" asChild>
            <Link href="/review">
              <ArrowLeft />
              Обзор недели
            </Link>
          </Button>
          <div className="flex gap-2">
            {proposal && (
              <Button variant="outline" onClick={() => setStep("review")} disabled={busy}>
                К предложению
                <ArrowRight />
              </Button>
            )}
            <Button size="lg" onClick={() => void ask()} disabled={busy}>
              <Sparkles />
              Предложить правки
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const total = proposal.goals.reduce((sum, g) => sum + changeCount(g.diff), 0);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Правки от ИИ</h1>
        <p className="mt-2 text-muted-foreground">
          {total === 0
            ? "ИИ считает, что план менять не нужно."
            : `Недели ${currentWeek}–${PLAN_WEEKS}: ${total} ${plural(total, ["изменение", "изменения", "изменений"])}. Выполненные задачи не трогаются.`}
        </p>
      </div>
      {stale && (
        <Alert>
          <AlertDescription>
            После этого предложения задачи изменились или началась новая неделя. Попроси ИИ ещё раз, чтобы он учёл
            текущий план.
          </AlertDescription>
        </Alert>
      )}
      {proposal.goals.map((goal) => (
        <GoalChanges key={goal.goalId} goal={goal} />
      ))}
      <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => setStep("ask")} disabled={busy}>
              <ArrowLeft />
              Попросить иначе
            </Button>
            <Button variant="ghost" onClick={discard} disabled={busy}>
              Отменить
            </Button>
          </div>
          <Button onClick={apply} disabled={busy || stale || total === 0}>
            {pending ? <Loader2 className="animate-spin" /> : <Check />}
            Применить правки
          </Button>
        </div>
      </div>
    </div>
  );
}

function ScopeOption(props: { checked: boolean; onSelect: () => void; title: string; meta: string; order?: number }) {
  return (
    <label
      style={props.order !== undefined ? goalColorStyle(props.order) : undefined}
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 hover:bg-muted/50",
        props.checked && "border-primary bg-primary/5",
      )}
    >
      <input type="radio" name="scope" checked={props.checked} onChange={props.onSelect} className="accent-primary" />
      {props.order !== undefined && <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-goal" />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{props.title}</span>
        <span className="block text-xs text-muted-foreground">{props.meta}</span>
      </span>
    </label>
  );
}

function GoalChanges({ goal }: { goal: GoalProposal }) {
  const { diff } = goal;
  const count = changeCount(diff);
  return (
    <Card style={goalColorStyle(goal.goalIndex)} className="border-t-4 border-t-goal">
      <CardHeader className="gap-2">
        <h2 className="text-lg leading-snug font-semibold">{goal.title}</h2>
        <p className="rounded-lg bg-goal/10 px-3 py-2 text-sm">{goal.comment}</p>
        <p className="text-xs text-muted-foreground">
          {count === 0
            ? "без изменений"
            : [
                diff.moved.length && `перенесено ${diff.moved.length}`,
                diff.added.length && `добавлено ${diff.added.length}`,
                diff.removed.length && `убрано ${diff.removed.length}`,
                diff.renamedStages.length && `этапов переименовано ${diff.renamedStages.length}`,
              ]
                .filter(Boolean)
                .join(" · ")}
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {diff.renamedStages.length > 0 && (
          <ChangeList title="Этапы">
            {diff.renamedStages.map((s) => (
              <li key={s.month} className="flex gap-2">
                <span className="w-16 shrink-0 text-xs text-muted-foreground">Месяц {s.month}</span>
                <span>
                  <span className="text-muted-foreground line-through">{s.from}</span> → {s.to}
                </span>
              </li>
            ))}
          </ChangeList>
        )}
        {diff.moved.length > 0 && (
          <ChangeList title="Перенесено">
            {diff.moved.map((t, i) => (
              <li key={i} className="flex gap-2">
                <ArrowRight aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span>
                  {t.title}{" "}
                  <span className="text-xs whitespace-nowrap text-muted-foreground">
                    нед. {t.from} → {t.to}
                  </span>
                </span>
              </li>
            ))}
          </ChangeList>
        )}
        {diff.added.length > 0 && (
          <ChangeList title="Новые задачи">
            {diff.added.map((t, i) => (
              <li key={i} className="flex gap-2">
                <Plus aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                <span>
                  {t.title} <span className="text-xs whitespace-nowrap text-muted-foreground">нед. {t.week}</span>
                </span>
              </li>
            ))}
          </ChangeList>
        )}
        {diff.removed.length > 0 && (
          <ChangeList title="Убрано">
            {diff.removed.map((t, i) => (
              <li key={i} className="flex gap-2 text-muted-foreground">
                <Minus aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  <span className="line-through">{t.title}</span>{" "}
                  <span className="text-xs whitespace-nowrap">нед. {t.week}</span>
                </span>
              </li>
            ))}
          </ChangeList>
        )}
        {diff.kept.length > 0 && (
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight aria-hidden className="size-3.5 transition-transform group-open:rotate-90" />
              Без изменений: {tasks(diff.kept.length)}
            </summary>
            <ul className="mt-2 flex flex-col gap-1">
              {diff.kept.map((t, i) => (
                <li key={i} className="flex gap-2">
                  <span className="w-14 shrink-0 text-xs text-muted-foreground">Нед. {t.week}</span>
                  {t.title}
                </li>
              ))}
            </ul>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function ChangeList({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </section>
  );
}
