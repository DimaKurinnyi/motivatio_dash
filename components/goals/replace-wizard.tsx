"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronRight, Loader2, RefreshCw, Replace, Sparkles } from "lucide-react";
import { applyReplacement, cancelReplacement, saveReplacementAnswers, startReplacement } from "@/app/goals/actions";
import { OnboardingSteps } from "@/components/onboarding/steps";
import { QuestionField } from "@/components/onboarding/question-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PlanGoal } from "@/lib/ai/schemas";
import { PLAN_WEEKS } from "@/lib/dates";
import { postJson } from "@/lib/fetch-json";
import { formatNumber, plural } from "@/lib/format";
import { goalColorStyle } from "@/lib/goal-colors";
import { AI_GOAL_TYPE_LABEL } from "@/lib/labels";
import { GOAL_MAX_LENGTH, GOAL_MIN_LENGTH, isAnswered, type Answers } from "@/lib/onboarding";
import type { ReplacementDraft, ReplacementQuestions } from "@/lib/replace";

type Props = {
  goal: { id: string; title: string; order: number };
  currentWeek: number;
  /** Hours a week the new goal may take. */
  freeHours: number;
  initialTitle: string;
  initialQuestions: ReplacementQuestions | null;
  initialAnswers: Answers;
  initialDraft: ReplacementDraft | null;
  /** Title of another goal whose replacement was started and not finished; starting here drops it. */
  otherGoalInProgress: string | null;
};

type Step = "goal" | "questions" | "preview";
const STEP_NUMBER = { goal: 1, questions: 2, preview: 3 } as const;

/** Replacing one goal: the new goal's text → a few questions about it → its plan to the end → confirm. */
export function ReplaceWizard(props: Props) {
  const { goal, currentWeek, freeHours } = props;
  const [step, setStep] = useState<Step>(props.initialDraft ? "preview" : props.initialTitle ? "questions" : "goal");
  const [title, setTitle] = useState(props.initialTitle);
  const [savedTitle, setSavedTitle] = useState(props.initialTitle);
  const [questions, setQuestions] = useState(props.initialQuestions);
  const [answers, setAnswers] = useState(props.initialAnswers);
  const [draft, setDraft] = useState(props.initialDraft);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [pending, startTransition] = useTransition();
  const requested = useRef(false);

  const weeksLeft = PLAN_WEEKS - currentWeek + 1;

  async function loadQuestions() {
    setLoadError(null);
    const result = await postJson<{ questions: ReplacementQuestions }>("/api/ai/replace/questions");
    if (result.ok) setQuestions(result.data.questions);
    else setLoadError(result.error);
  }

  // Questions are generated once per new goal text, when the questions step opens without them.
  useEffect(() => {
    if (step !== "questions" || questions || requested.current) return;
    requested.current = true;
    void loadQuestions();
  }, [step, questions]);

  function submitGoal() {
    setError(null);
    startTransition(async () => {
      const result = await startReplacement(goal.id, title);
      if (result.error) return setError(result.error);
      if (title.trim() !== savedTitle) {
        // A new text means new questions and a new plan.
        setSavedTitle(title.trim());
        setQuestions(null);
        setAnswers({});
        setDraft(null);
        requested.current = false;
      }
      setStep("questions");
    });
  }

  async function buildPlan() {
    setGenerating(true);
    setError(null);
    const result = await postJson<{ draft: ReplacementDraft }>("/api/ai/replace/plan");
    setGenerating(false);
    if (!result.ok) return setError(result.error);
    setDraft(result.data.draft);
    setStep("preview");
    window.scrollTo({ top: 0 });
  }

  function submitAnswers() {
    if (!questions) return;
    // Unanswered questions count as skipped, as in onboarding.
    const next = { ...answers };
    for (const q of questions.questions) {
      if (!isAnswered(next[q.id])) next[q.id] = { value: "", skipped: true };
    }
    setAnswers(next);
    setError(null);
    startTransition(async () => {
      const result = await saveReplacementAnswers(next);
      if (result.error) setError(result.error);
      else await buildPlan();
    });
  }

  function apply() {
    if (!draft) return;
    const ok = window.confirm(
      `Заменить «${goal.title}» на «${draft.goal.title}»?\n\n` +
        "Задачи и отметки прежней цели уйдут вместе с ней. Версия плана до замены сохранится — " +
        "её можно вернуть в меню «Изменить цели» на дашборде.",
    );
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await applyReplacement();
      if (result?.error) setError(result.error);
    });
  }

  function cancel() {
    if (!window.confirm("Отменить замену? Новая цель, ответы и её план не сохранятся.")) return;
    startTransition(() => cancelReplacement());
  }

  const busy = pending || generating;

  return (
    <div className="flex flex-col gap-5" style={goalColorStyle(goal.order)}>
      <OnboardingSteps current={STEP_NUMBER[step]} steps={["Новая цель", "Вопросы", "План"]} />

      {step === "goal" && (
        <>
          <div>
            <h1 className="text-2xl font-semibold">Заменить цель</h1>
            <p className="mt-2 flex items-start gap-2 text-muted-foreground">
              <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-goal" />
              <span>
                Сейчас: <span className="font-medium text-foreground">{goal.title}</span>
              </span>
            </p>
          </div>
          {props.otherGoalInProgress && (
            <Alert>
              <AlertDescription>
                Ты начинал менять цель «{props.otherGoalInProgress}» и не закончил. Если продолжишь здесь, та замена
                отменится.
              </AlertDescription>
            </Alert>
          )}
          <Card>
            <CardContent className="flex flex-col gap-4 py-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="new-goal">Новая цель</Label>
                <Textarea
                  id="new-goal"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Например: подготовиться к полумарафону"
                  maxLength={GOAL_MAX_LENGTH}
                  rows={2}
                  aria-invalid={Boolean(error)}
                  className="bg-background"
                />
                <div className="flex justify-between text-xs">
                  <span className="text-destructive">{error}</span>
                  <span className="text-muted-foreground">
                    {title.trim().length}/{GOAL_MAX_LENGTH}
                  </span>
                </div>
              </div>
              <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
                <li>
                  План новой цели — с недели {currentWeek} по {PLAN_WEEKS}: {weeksLeft}{" "}
                  {plural(weeksLeft, ["неделя", "недели", "недель"])}. Две другие цели остаются как есть.
                </li>
                <li>Время — до {formatNumber(freeHours)} ч в неделю: столько освобождает прежняя цель.</li>
                <li>
                  Задачи и отметки прежней цели уйдут вместе с ней. Версия плана до замены сохранится — её можно будет
                  вернуть.
                </li>
              </ul>
            </CardContent>
          </Card>
          <div className="flex justify-between gap-2">
            <Button variant="ghost" asChild>
              <Link href={`/goals/${goal.id}`}>
                <ArrowLeft />
                Назад к цели
              </Link>
            </Button>
            <Button size="lg" onClick={submitGoal} disabled={busy || title.trim().length < GOAL_MIN_LENGTH}>
              {pending && <Loader2 className="animate-spin" />}
              Далее
              <ArrowRight />
            </Button>
          </div>
        </>
      )}

      {step === "questions" && generating && (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Sparkles className="size-8 animate-pulse" />
            <p className="font-medium">
              ИИ собирает план новой цели на недели {currentWeek}–{PLAN_WEEKS}…
            </p>
            <p className="text-sm text-muted-foreground">Обычно это занимает до минуты. Не закрывай вкладку.</p>
          </CardContent>
        </Card>
      )}

      {step === "questions" && !generating && !questions && (
        <Card>
          <CardContent className="flex flex-col gap-4 py-6">
            {loadError ? (
              <>
                <Alert variant="destructive">
                  <AlertDescription>{loadError}</AlertDescription>
                </Alert>
                <div className="flex gap-2">
                  <Button onClick={() => void loadQuestions()}>Попробовать ещё раз</Button>
                  <Button variant="ghost" onClick={() => setStep("goal")}>
                    Изменить цель
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 font-medium">
                  <Loader2 className="size-4 animate-spin" />
                  ИИ определяет тип цели и готовит вопросы…
                </div>
                <p className="text-sm text-muted-foreground">{savedTitle}</p>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {step === "questions" && !generating && questions && (
        <>
          <div>
            <Badge variant="secondary">{AI_GOAL_TYPE_LABEL[questions.type]}</Badge>
            <h1 className="mt-2 text-2xl font-semibold">{questions.normalizedTitle}</h1>
            <p className="mt-1 text-muted-foreground">
              Пара вопросов, чтобы план на оставшиеся {weeksLeft} {plural(weeksLeft, ["неделю", "недели", "недель"])}{" "}
              подходил тебе. График и часы уже известны из первого плана.
            </p>
          </div>
          {questions.questions.map((q) => (
            <QuestionField
              key={q.id}
              text={q.text}
              options={q.options}
              allowFreeText={q.allowFreeText}
              answer={answers[q.id]}
              onChange={(answer) => setAnswers((prev) => ({ ...prev, [q.id]: answer }))}
            />
          ))}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => setStep("goal")} disabled={busy}>
              <ArrowLeft />
              Изменить цель
            </Button>
            <Button size="lg" onClick={submitAnswers} disabled={busy}>
              {pending && <Loader2 className="animate-spin" />}
              {error ? "Попробовать ещё раз" : draft ? "Пересобрать план" : "Собрать план"}
              <Sparkles />
            </Button>
          </div>
        </>
      )}

      {step === "preview" && draft && (
        <>
          <div>
            <h1 className="text-2xl font-semibold">План новой цели</h1>
            <p className="mt-1 text-muted-foreground">
              Вместо «{goal.title}». После замены задачи можно будет переименовать, добавить и перенести.
            </p>
          </div>
          {draft.fromWeek !== currentWeek && (
            <Alert>
              <AlertDescription>
                План собран на неделе {draft.fromWeek}, а сейчас неделя {currentWeek}. Пересобери его, чтобы он
                начинался с этой недели.
              </AlertDescription>
            </Alert>
          )}
          <DraftPreview goal={draft.goal} />
          <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">
                <Button variant="ghost" onClick={() => setStep("questions")} disabled={busy}>
                  <ArrowLeft />
                  Изменить ответы
                </Button>
                <Button variant="ghost" onClick={cancel} disabled={busy}>
                  Отменить замену
                </Button>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => void buildPlan()} disabled={busy}>
                  {generating ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  {generating ? "Пересобираю…" : "Пересобрать"}
                </Button>
                <Button onClick={apply} disabled={busy || draft.fromWeek !== currentWeek}>
                  {pending ? <Loader2 className="animate-spin" /> : <Replace />}
                  Заменить цель
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function DraftPreview({ goal }: { goal: PlanGoal }) {
  const taskCount = goal.milestones.reduce((sum, m) => sum + m.tasks.length, 0);
  return (
    <Card className="border-t-4 border-t-goal">
      <CardHeader className="gap-3">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-goal/12 px-2 py-0.5 text-xs font-medium">
          <span aria-hidden className="size-2 rounded-full bg-goal" />
          {AI_GOAL_TYPE_LABEL[goal.type]}
        </span>
        <h2 className="text-xl leading-snug font-semibold">{goal.title}</h2>
        <dl className="grid gap-1 text-sm">
          <div>
            <dt className="inline text-muted-foreground">Критерий успеха: </dt>
            <dd className="inline">{goal.successCriteria}</dd>
          </div>
          {goal.metric && (
            <div>
              <dt className="inline text-muted-foreground">Метрика: </dt>
              <dd className="inline">
                {formatNumber(goal.metric.start)} → {formatNumber(goal.metric.target)} {goal.metric.unit}
              </dd>
            </div>
          )}
          {goal.habit && (
            <div>
              <dt className="inline text-muted-foreground">Привычка: </dt>
              <dd className="inline">
                {goal.habit.title}, {goal.habit.timesPerWeek} {plural(goal.habit.timesPerWeek, ["раз", "раза", "раз"])}{" "}
                в неделю
              </dd>
            </div>
          )}
          <div>
            <dt className="inline text-muted-foreground">Нагрузка: </dt>
            <dd className="inline">
              до {formatNumber(goal.weeklyHours)} ч в неделю · {taskCount}{" "}
              {plural(taskCount, ["задача", "задачи", "задач"])}
            </dd>
          </div>
        </dl>
        {goal.assumptions.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-sm dark:border-amber-500/30 dark:bg-amber-950/30">
            {goal.assumptions.map((assumption) => (
              <li key={assumption} className="flex gap-2">
                <Badge variant="outline" className="shrink-0 border-amber-400 text-amber-800 dark:text-amber-300">
                  допущение
                </Badge>
                {assumption}
              </li>
            ))}
          </ul>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {[...goal.milestones]
          .sort((a, b) => a.month - b.month)
          .map((milestone, i) => (
            <details key={milestone.month} open={i === 0} className="group rounded-lg border">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
                />
                <span className="w-16 shrink-0 text-xs text-muted-foreground">Месяц {milestone.month}</span>
                <span className="min-w-0 flex-1 font-medium">{milestone.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {milestone.tasks.length} {plural(milestone.tasks.length, ["задача", "задачи", "задач"])}
                </span>
              </summary>
              <ul className="flex flex-col gap-1 border-t px-3 py-2 text-sm">
                {[...milestone.tasks]
                  .sort((a, b) => a.week - b.week)
                  .map((task, j) => (
                    <li key={`${task.week}-${j}`} className="flex gap-2">
                      <span className="w-14 shrink-0 pt-0.5 text-xs text-muted-foreground">Нед. {task.week}</span>
                      <span>{task.title}</span>
                    </li>
                  ))}
              </ul>
            </details>
          ))}
      </CardContent>
    </Card>
  );
}
