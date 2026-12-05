"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2, Sparkles } from "lucide-react";
import { saveAnswers } from "@/app/onboarding/actions";
import { QuestionField } from "@/components/onboarding/question-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { Question } from "@/lib/ai/schemas";
import { postJson } from "@/lib/fetch-json";
import { AI_GOAL_TYPE_LABEL } from "@/lib/labels";
import {
  COMMON_QUESTIONS,
  isAnswered,
  type Answers,
  type StoredFollowUp,
  type StoredQuestions,
} from "@/lib/onboarding";

type Screen = { key: string; title: string; badge?: string; hint?: string; questions: Question[] };

type Props = {
  goals: string[];
  initialQuestions: StoredQuestions | null;
  initialAnswers: Answers;
  initialFollowUps: StoredFollowUp[] | null;
};

export function QuestionsWizard({ goals, initialQuestions, initialAnswers, initialFollowUps }: Props) {
  const router = useRouter();
  const [questions, setQuestions] = useState(initialQuestions);
  const [followUps, setFollowUps] = useState(initialFollowUps);
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [screenIndex, setScreenIndex] = useState(() =>
    firstOpenScreen(buildScreens(initialQuestions, initialFollowUps), initialAnswers),
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, startSaving] = useTransition();
  const requested = useRef(false);

  const screens = buildScreens(questions, followUps);
  const screen = screens[Math.min(screenIndex, screens.length - 1)];
  const isLast = screenIndex >= screens.length - 1;

  async function loadQuestions() {
    const result = await postJson<{ questions: StoredQuestions }>("/api/ai/questions");
    if (result.ok) {
      setQuestions(result.data.questions);
      setLoadError(null);
    } else {
      setLoadError(result.error);
    }
  }

  useEffect(() => {
    if (questions || requested.current) return;
    requested.current = true;
    void loadQuestions();
  }, [questions]);

  // Unanswered questions on a screen the user moves past count as skipped.
  function answersWithSkips(): Answers {
    const next = { ...answers };
    for (const q of screen.questions) {
      if (!isAnswered(next[q.id])) next[q.id] = { value: "", skipped: true };
    }
    return next;
  }

  function goNext() {
    const next = answersWithSkips();
    setAnswers(next);
    startSaving(async () => {
      const result = await saveAnswers(next);
      if (result.error) setPlanError(result.error);
      else if (isLast) await buildPlan();
      else {
        setPlanError(null);
        setScreenIndex(screenIndex + 1);
        window.scrollTo({ top: 0 });
      }
    });
  }

  async function buildPlan() {
    setGenerating(true);
    setPlanError(null);
    const result = await postJson<{ followUps: StoredFollowUp[] } | { planId: string }>("/api/ai/plan");
    if (!result.ok) {
      setPlanError(result.error);
      setGenerating(false);
    } else if ("followUps" in result.data) {
      setFollowUps(result.data.followUps);
      setScreenIndex(buildScreens(questions, result.data.followUps).length - 1);
      setGenerating(false);
    } else {
      router.push("/onboarding/preview");
    }
  }

  if (!questions) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-4 py-6">
          {loadError ? (
            <>
              <Alert variant="destructive">
                <AlertDescription>{loadError}</AlertDescription>
              </Alert>
              <div className="flex gap-2">
                <Button onClick={() => void loadQuestions()}>Попробовать ещё раз</Button>
                <Button variant="ghost" asChild>
                  <Link href="/onboarding">Изменить цели</Link>
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 font-medium">
                <Loader2 className="size-4 animate-spin" />
                ИИ определяет тип целей и готовит вопросы…
              </div>
              <ul className="list-disc pl-5 text-sm text-muted-foreground">
                {goals.map((goal) => (
                  <li key={goal}>{goal}</li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  if (generating) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <Sparkles className="size-8 animate-pulse" />
          <p className="font-medium">ИИ собирает план на 26 недель…</p>
          <p className="text-sm text-muted-foreground">Обычно это занимает до минуты. Не закрывай вкладку.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>
            Экран {screenIndex + 1} из {screens.length}
          </span>
          <span>{Math.round(((screenIndex + 1) / screens.length) * 100)}%</span>
        </div>
        <Progress value={((screenIndex + 1) / screens.length) * 100} />
      </div>

      <div>
        {screen.badge && <Badge variant="secondary">{screen.badge}</Badge>}
        <h1 className="mt-2 text-2xl font-semibold">{screen.title}</h1>
        {screen.hint && <p className="mt-1 text-muted-foreground">{screen.hint}</p>}
      </div>

      {screen.questions.map((q) => (
        <QuestionField
          key={q.id}
          text={q.text}
          options={q.options}
          allowFreeText={q.allowFreeText}
          answer={answers[q.id]}
          onChange={(answer) => setAnswers((prev) => ({ ...prev, [q.id]: answer }))}
        />
      ))}

      {planError && (
        <Alert variant="destructive">
          <AlertDescription>{planError}</AlertDescription>
        </Alert>
      )}

      <div className="flex justify-between gap-2">
        {screenIndex === 0 ? (
          <Button variant="ghost" asChild>
            <Link href="/onboarding">
              <ArrowLeft />
              Изменить цели
            </Link>
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => setScreenIndex(screenIndex - 1)} disabled={saving}>
            <ArrowLeft />
            Назад
          </Button>
        )}
        <Button size="lg" onClick={goNext} disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {isLast ? (planError ? "Попробовать ещё раз" : "Собрать план") : "Далее"}
          {isLast ? <Sparkles /> : <ArrowRight />}
        </Button>
      </div>
    </div>
  );
}

function buildScreens(questions: StoredQuestions | null, followUps: StoredFollowUp[] | null): Screen[] {
  if (!questions) return [];
  const screens: Screen[] = [
    {
      key: "common",
      title: "Сначала про график",
      hint: "Эти вопросы задаются один раз для всех целей.",
      questions: COMMON_QUESTIONS,
    },
    ...questions.goals.map((goal) => ({
      key: `goal-${goal.index}`,
      title: goal.normalizedTitle,
      badge: AI_GOAL_TYPE_LABEL[goal.type],
      questions: goal.questions,
    })),
  ];
  if (followUps?.length) {
    screens.push({
      key: "follow-ups",
      title: "Ещё пара уточнений",
      hint: "Без этих ответов план получился бы гаданием.",
      questions: followUps.map((f) => ({
        id: f.id,
        text: `${questions.goals[f.goalIndex]?.normalizedTitle ?? "Цель"}: ${f.text}`,
        options: f.options,
        allowFreeText: true,
      })),
    });
  }
  return screens;
}

function firstOpenScreen(screens: Screen[], answers: Answers): number {
  const index = screens.findIndex((s) => s.questions.some((q) => !isAnswered(answers[q.id])));
  return index === -1 ? Math.max(screens.length - 1, 0) : index;
}
