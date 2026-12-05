import type { PlanGoal, QuestionsResponse } from "@/lib/ai/schemas";
import { GOAL_COUNT } from "@/lib/onboarding";

// Replacing one goal of the active plan: state shared by the server and the wizard.

/** The new goal's type and questions; ids are r-q1, r-q2… */
export type ReplacementQuestions = Omit<QuestionsResponse["goals"][number], "index">;

/** The AI plan for the new goal, from the week it was generated in to the end of the plan. */
export type ReplacementDraft = { fromWeek: number; goal: PlanGoal };

/**
 * Hours a week the new goal may take: the plan budget minus what the kept goals use. Goals of plans
 * made before goals stored their hours count as an even share of the budget.
 */
export function freeWeeklyHours(planHours: number, kept: { weeklyHours: number | null }[]): number {
  const used = kept.reduce((sum, g) => sum + (g.weeklyHours ?? planHours / GOAL_COUNT), 0);
  return Math.max(1, Math.round((planHours - used) * 10) / 10);
}
