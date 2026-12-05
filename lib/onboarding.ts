import { z } from "zod";
import type { FollowUp, Question, QuestionsResponse } from "@/lib/ai/schemas";

export const GOAL_COUNT = 3;
export const GOAL_MIN_LENGTH = 5;
export const GOAL_MAX_LENGTH = 200;

export const goalsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(GOAL_MIN_LENGTH, `Цель — от ${GOAL_MIN_LENGTH} символов`)
      .max(GOAL_MAX_LENGTH, `Цель — до ${GOAL_MAX_LENGTH} символов`),
  )
  .length(GOAL_COUNT);

// Asked once for all goals, before the per-goal screens. Fixed in code, not generated,
// so the hours answer always maps to a budget.
export const HOURS_QUESTION_ID = "c1";
export const COMMON_QUESTIONS: Question[] = [
  {
    id: HOURS_QUESTION_ID,
    text: "Сколько часов в неделю ты готов выделять на все цели вместе?",
    options: ["до 3", "3–5", "5–10", "10+"],
    allowFreeText: false,
  },
  {
    id: "c2",
    text: "В какие дни и в какое время удобнее заниматься?",
    options: ["Будни утром", "Будни вечером", "Выходные", "Когда получится"],
    allowFreeText: true,
  },
  {
    id: "c3",
    text: "Есть ли ограничения по графику или нагрузке?",
    options: ["Нет", "Тяжёлая работа", "Сменный график", "Частые поездки"],
    allowFreeText: true,
  },
];

const HOURS_BY_OPTION: Record<string, number> = { "до 3": 3, "3–5": 5, "5–10": 10, "10+": 15 };
// A skipped hours question gets the cautious assumption.
const DEFAULT_HOURS = 3;

export const answerSchema = z.object({
  value: z.string().trim().max(1000),
  skipped: z.boolean(),
});
export type Answer = z.infer<typeof answerSchema>;

export const answersSchema = z.record(z.string().max(40), answerSchema);
export type Answers = z.infer<typeof answersSchema>;

export type StoredQuestions = QuestionsResponse;
export type StoredFollowUp = FollowUp & { id: string };

export function weeklyHoursBudget(answers: Answers): number {
  const answer = answers[HOURS_QUESTION_ID];
  if (!answer || answer.skipped) return DEFAULT_HOURS;
  return HOURS_BY_OPTION[answer.value] ?? DEFAULT_HOURS;
}

export function isAnswered(answer: Answer | undefined): boolean {
  return Boolean(answer && (answer.skipped || answer.value.length > 0));
}

/** The answer as the model should see it; null when skipped or empty. */
export function answerText(answer: Answer | undefined): string | null {
  if (!answer || answer.skipped || answer.value.length === 0) return null;
  return answer.value;
}
