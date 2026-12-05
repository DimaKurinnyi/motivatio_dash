import type { GoalType } from "@/generated/prisma/enums";

export const GOAL_TYPE_LABEL: Record<GoalType, string> = {
  SKILL: "Навык",
  METRIC: "Метрика",
  HABIT: "Привычка",
  PROJECT: "Проект",
};

export const AI_GOAL_TYPE_LABEL: Record<string, string> = {
  skill: "Навык",
  metric: "Метрика",
  habit: "Привычка",
  project: "Проект",
};
