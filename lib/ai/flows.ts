import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { generateChecked } from "@/lib/ai/generate";
import { mockPlan, mockQuestions } from "@/lib/ai/mock";
import { PLAN_PROMPT_VERSION, planPrompt, planSystem } from "@/lib/ai/prompts/plan";
import { QUESTIONS_PROMPT_VERSION, QUESTIONS_SYSTEM, questionsPrompt } from "@/lib/ai/prompts/questions";
import {
  planModelSchema,
  planStrictSchema,
  questionsModelSchema,
  questionsStrictSchema,
  type QuestionsResponse,
} from "@/lib/ai/schemas";
import { toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import {
  answersSchema,
  answerText,
  COMMON_QUESTIONS,
  GOAL_COUNT,
  weeklyHoursBudget,
  type StoredFollowUp,
  type StoredQuestions,
} from "@/lib/onboarding";
import { saveDraftPlan } from "@/lib/plan";
import { getToday } from "@/lib/today";

export class OnboardingStateError extends Error {}

/** AI call 1. Returns the saved questions if they were already generated for these goals. */
export async function ensureQuestions(userId: string): Promise<StoredQuestions> {
  const onboarding = await db.onboarding.findUnique({ where: { userId } });
  if (!onboarding || onboarding.goals.length !== GOAL_COUNT) {
    throw new OnboardingStateError("Сначала введи три цели.");
  }
  if (onboarding.questions) return onboarding.questions as StoredQuestions;

  const { data } = await generateChecked({
    userId,
    kind: "questions",
    promptVersion: QUESTIONS_PROMPT_VERSION,
    system: QUESTIONS_SYSTEM,
    prompt: questionsPrompt(onboarding.goals),
    modelSchema: questionsModelSchema,
    strictSchema: questionsStrictSchema(GOAL_COUNT),
    mock: () => mockQuestions(onboarding.goals),
  });

  const questions = withUniqueIds(data);
  await db.onboarding.update({
    where: { userId },
    data: { questions: questions as Prisma.InputJsonValue, followUps: Prisma.DbNull },
  });
  return questions;
}

// The model numbers questions q1, q2… inside each goal; answers are keyed across all goals.
function withUniqueIds(data: QuestionsResponse): StoredQuestions {
  return {
    goals: [...data.goals]
      .sort((a, b) => a.index - b.index)
      .map((goal) => ({
        ...goal,
        questions: goal.questions.map((q, i) => ({ ...q, id: `g${goal.index}-q${i + 1}` })),
      })),
  };
}

export type PlanFlowResult = { followUps: StoredFollowUp[] } | { planId: string };

/**
 * AI call 2. The first time, the model may answer with up to one follow-up question per goal
 * instead of a plan; after those are answered it must return a plan.
 */
export async function generatePlan(userId: string): Promise<PlanFlowResult> {
  const onboarding = await db.onboarding.findUnique({ where: { userId } });
  if (!onboarding?.questions) throw new OnboardingStateError("Сначала ответь на вопросы.");

  const questions = onboarding.questions as StoredQuestions;
  const answers = answersSchema.parse(onboarding.answers ?? {});
  const followUps = (onboarding.followUps as StoredFollowUp[] | null) ?? null;
  const allowFollowUps = followUps === null;
  const budget = weeklyHoursBudget(answers);
  const startDate = await getToday();

  const goals = questions.goals.map((goal) => ({
    title: goal.normalizedTitle,
    type: goal.type,
    qa: [
      ...goal.questions.map((q) => ({ question: q.text, answer: answerText(answers[q.id]) })),
      ...(followUps ?? [])
        .filter((f) => f.goalIndex === goal.index)
        .map((f) => ({ question: f.text, answer: answerText(answers[f.id]) })),
    ],
  }));

  const { data, raw } = await generateChecked({
    userId,
    kind: "plan",
    promptVersion: PLAN_PROMPT_VERSION,
    system: planSystem(allowFollowUps),
    prompt: planPrompt({
      startDate: toDateKey(startDate),
      weeklyHoursBudget: budget,
      common: COMMON_QUESTIONS.map((q) => ({ question: q.text, answer: answerText(answers[q.id]) })),
      goals,
    }),
    modelSchema: planModelSchema,
    strictSchema: planStrictSchema({ goalCount: GOAL_COUNT, weeklyHoursBudget: budget, allowFollowUps }),
    mock: () => mockPlan(goals, budget),
  });

  if (data.followUps.length > 0) {
    const stored: StoredFollowUp[] = data.followUps.map((f) => ({ ...f, id: `f${f.goalIndex}` }));
    await db.onboarding.update({ where: { userId }, data: { followUps: stored } });
    return { followUps: stored };
  }

  const planId = await saveDraftPlan(userId, {
    plan: data,
    raw,
    answers: {
      goals: onboarding.goals,
      questions,
      followUps,
      answers,
    } as Prisma.InputJsonValue,
    promptVersion: PLAN_PROMPT_VERSION,
    weeklyHours: budget,
    startDate,
  });
  return { planId };
}
