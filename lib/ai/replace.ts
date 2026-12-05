import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { generateChecked } from "@/lib/ai/generate";
import { mockGoalPlan, mockQuestions } from "@/lib/ai/mock";
import {
  REPLACE_PROMPT_VERSION,
  REPLACE_QUESTIONS_SYSTEM,
  replacePlanPrompt,
  replacePlanSystem,
  replaceQuestionsPrompt,
} from "@/lib/ai/prompts/replace";
import { goalPlanStrictSchema, planGoalSchema, questionsModelSchema, questionsStrictSchema } from "@/lib/ai/schemas";
import { planPosition, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { answersSchema, answerText, COMMON_QUESTIONS } from "@/lib/onboarding";
import { freeWeeklyHours, type ReplacementDraft, type ReplacementQuestions } from "@/lib/replace";
import { getToday } from "@/lib/today";

// Replacing one goal of the active plan: the new goal gets its own questions (AI call 1 for a
// single goal), then a plan from the current week to the end, inside the hours the old goal frees.

export class ReplaceStateError extends Error {}

/** The user's replacement in progress, with the goal it replaces and that goal's plan. */
export async function findReplacement(userId: string) {
  const replacement = await db.goalReplacement.findUnique({
    where: { userId },
    include: {
      goal: {
        include: {
          plan: {
            include: { goals: { orderBy: { order: "asc" }, select: { id: true, title: true, weeklyHours: true } } },
          },
        },
      },
    },
  });
  // A replacement left over from a plan that is no longer active is stale.
  if (!replacement || replacement.goal.plan.status !== "ACTIVE" || replacement.goal.plan.userId !== userId) return null;
  return replacement;
}

type Replacement = NonNullable<Awaited<ReturnType<typeof findReplacement>>>;

/** The plan week a replacement starts from: the current one. Throws if the plan has ended. */
export async function replacementStartWeek(plan: { startDate: Date }): Promise<{ fromWeek: number; today: Date }> {
  const today = await getToday();
  const position = planPosition(plan.startDate, today);
  if (position.finished) throw new ReplaceStateError("План уже завершён — цель в нём не заменить. Начни новый план.");
  return { fromWeek: position.week, today };
}

function keptGoals(replacement: Replacement): { id: string; title: string; weeklyHours: number | null }[] {
  return replacement.goal.plan.goals.filter((g) => g.id !== replacement.goalId);
}

/** AI call 1 for the new goal. Returns the saved questions if they were already generated. */
export async function ensureReplacementQuestions(userId: string): Promise<ReplacementQuestions> {
  const replacement = await findReplacement(userId);
  if (!replacement) throw new ReplaceStateError("Сначала напиши новую цель.");
  if (replacement.questions) return replacement.questions as ReplacementQuestions;

  const { fromWeek } = await replacementStartWeek(replacement.goal.plan);
  const { data } = await generateChecked({
    userId,
    kind: "replace-questions",
    promptVersion: REPLACE_PROMPT_VERSION,
    system: REPLACE_QUESTIONS_SYSTEM,
    prompt: replaceQuestionsPrompt({
      title: replacement.title,
      fromWeek,
      keptGoals: keptGoals(replacement).map((g) => g.title),
    }),
    modelSchema: questionsModelSchema,
    strictSchema: questionsStrictSchema(1),
    mock: () => mockQuestions([replacement.title]),
  });

  const goal = data.goals[0];
  const questions: ReplacementQuestions = {
    type: goal.type,
    normalizedTitle: goal.normalizedTitle,
    questions: goal.questions.map((q, i) => ({ ...q, id: `r-q${i + 1}` })),
  };
  await db.goalReplacement.update({
    where: { userId },
    data: { questions: questions as Prisma.InputJsonValue, draft: Prisma.DbNull },
  });
  return questions;
}

/** AI call 2 for the new goal: its stages and tasks from the current week. Saved as the draft. */
export async function generateReplacementPlan(userId: string): Promise<ReplacementDraft> {
  const replacement = await findReplacement(userId);
  if (!replacement?.questions) throw new ReplaceStateError("Сначала ответь на вопросы о новой цели.");

  const { plan } = replacement.goal;
  const { fromWeek, today } = await replacementStartWeek(plan);
  const kept = keptGoals(replacement);
  const freeHours = freeWeeklyHours(plan.weeklyHours, kept);

  const questions = replacement.questions as ReplacementQuestions;
  const answers = answersSchema.parse(replacement.answers ?? {});
  // The schedule answers were given once, when the plan was made.
  const planAnswers = answersSchema.safeParse((plan.answers as { answers?: unknown } | null)?.answers ?? {});
  const common = planAnswers.success ? planAnswers.data : {};

  const { data } = await generateChecked({
    userId,
    kind: "replace-plan",
    promptVersion: REPLACE_PROMPT_VERSION,
    system: replacePlanSystem({ fromWeek, freeHours }),
    prompt: replacePlanPrompt({
      today: toDateKey(today),
      fromWeek,
      freeHours,
      common: COMMON_QUESTIONS.map((q) => ({ question: q.text, answer: answerText(common[q.id]) })),
      keptGoals: kept.map((g) => g.title),
      goal: {
        title: questions.normalizedTitle,
        type: questions.type,
        qa: questions.questions.map((q) => ({ question: q.text, answer: answerText(answers[q.id]) })),
      },
    }),
    modelSchema: planGoalSchema,
    strictSchema: goalPlanStrictSchema({ fromWeek, weeklyHoursBudget: freeHours }),
    mock: () =>
      mockGoalPlan(
        { title: questions.normalizedTitle, type: questions.type },
        Math.max(1, Math.floor(freeHours)),
        fromWeek,
      ),
  });

  const draft: ReplacementDraft = { fromWeek, goal: data };
  await db.goalReplacement.update({ where: { userId }, data: { draft: draft as Prisma.InputJsonValue } });
  return draft;
}
