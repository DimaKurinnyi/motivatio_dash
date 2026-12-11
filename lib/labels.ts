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

export const JOURNAL_MAX_LENGTH = 500;

/** The 1–5 mark of a journal day. */
export const MOOD_LABELS = ["тяжёлый день", "так себе", "нормально", "хороший день", "отличный день"];

export const WORKOUT_TYPES = ["RUN", "WALK", "CYCLING", "STRENGTH", "SWIM", "YOGA", "OTHER"] as const;

export const WORKOUT_TYPE_LABEL: Record<(typeof WORKOUT_TYPES)[number], string> = {
  RUN: "Бег",
  WALK: "Ходьба",
  CYCLING: "Велосипед",
  STRENGTH: "Силовая",
  SWIM: "Плавание",
  YOGA: "Йога, растяжка",
  OTHER: "Другое",
};

/** The 1–5 energy mark of a health day. */
export const ENERGY_LABELS = ["без сил", "вяло", "нормально", "бодро", "полон сил"];
