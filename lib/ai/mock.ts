import type { GoalFacts } from "@/lib/ai/prompts/replan";
import type { AiGoalType, PlanGoal, PlanResponse, QuestionsResponse, ReplanResponse } from "@/lib/ai/schemas";
import { MONTH_WEEKS, monthForWeek, PLAN_WEEKS } from "@/lib/dates";
import type { TaskLine } from "@/lib/replan";

// Deterministic stand-ins for the model, used when AI_MOCK=1: local development
// without an API key, and the hardcoded questions of development stage 2.

export function guessGoalType(goal: string): AiGoalType {
  const text = goal.toLowerCase();
  if (/раз в неделю|каждый день|ежедневно|бегать|медитир|привычк/.test(text)) return "habit";
  if (/кг|сумм|накоп|сбросить|похуде|\d/.test(text)) return "metric";
  if (/сайт|запустить|проект|приложени|написать книгу|сделать/.test(text)) return "project";
  return "skill";
}

const TYPE_QUESTION: Record<AiGoalType, { text: string; options: string[] }> = {
  skill: { text: "Какой у тебя уровень сейчас?", options: ["С нуля", "База", "Средний"] },
  metric: { text: "Какое значение сейчас и какое целевое?", options: ["Знаю оба", "Знаю только текущее"] },
  habit: { text: "Сколько раз в неделю хочешь это делать?", options: ["2", "3", "5", "Каждый день"] },
  project: { text: "Что значит «готово»?", options: ["Работает у меня", "Есть первые пользователи"] },
};

export function mockQuestions(goals: string[]): QuestionsResponse {
  return {
    goals: goals.map((goal, index) => {
      const type = guessGoalType(goal);
      return {
        index,
        type,
        normalizedTitle: goal.slice(0, 80),
        questions: [
          { id: "q1", text: "Как ты поймёшь через 6 месяцев, что цель достигнута?", options: ["Есть измеримый результат", "Пока не знаю"], allowFreeText: true },
          { id: "q2", text: "Где ты сейчас относительно этой цели?", options: ["В самом начале", "Уже есть база"], allowFreeText: true },
          { id: "q3", text: "Что уже пробовал и что мешало?", options: ["Ничего не пробовал", "Не хватало времени"], allowFreeText: true },
          { id: "q4", ...TYPE_QUESTION[type], allowFreeText: true },
        ],
      };
    }),
  };
}

export function mockPlan(goals: { title: string; type: AiGoalType }[], weeklyHoursBudget: number): PlanResponse {
  const hoursPerGoal = Math.max(1, Math.floor(weeklyHoursBudget / goals.length));
  return { followUps: [], goals: goals.map((goal) => mockGoalPlan(goal, hoursPerGoal, 1)) };
}

/** One goal's plan from `fromWeek` to week 26: a stage per remaining month, 1–2 tasks a week. */
export function mockGoalPlan(goal: { title: string; type: AiGoalType }, weeklyHours: number, fromWeek: number): PlanGoal {
  return {
    title: goal.title,
    type: goal.type,
    successCriteria: `Через 6 месяцев: ${goal.title.toLowerCase()}`,
    weeklyHours,
    assumptions: ["Тестовый план: AI_MOCK=1, ответы не анализировались"],
    milestones: MONTH_WEEKS.flatMap(([from, to], i) => {
      if (to < fromWeek) return [];
      const weeks = Array.from({ length: to - Math.max(from, fromWeek) + 1 }, (_, w) => Math.max(from, fromWeek) + w);
      return [
        {
          month: i + 1,
          title: `Месяц ${i + 1}: шаг к цели`,
          tasks: weeks.flatMap((week) =>
            week < fromWeek + 2
              ? [{ week, title: `Неделя ${week}: короткий первый шаг` }]
              : [
                  { week, title: `Неделя ${week}: основная задача` },
                  { week, title: `Неделя ${week}: повторить пройденное` },
                ],
          ),
        },
      ];
    }),
    metric: goal.type === "metric" ? { unit: "кг", start: 80, target: 70 } : null,
    habit: goal.type === "habit" ? { title: "Короткая практика", timesPerWeek: 3 } : null,
  };
}

/**
 * A correction that keeps the planned tasks, spreads overdue ones over the next weeks (one extra a
 * week at most) and fills any empty week, within 1–3 tasks a week counting the ones already done.
 */
export function mockReplan(goals: GoalFacts[], fromWeek: number): ReplanResponse {
  return {
    goals: goals.map((goal) => {
      const done = (week: number) => goal.doneAhead.filter((t) => t.week === week).length;
      const room = (week: number) => Math.max(0, 3 - done(week));
      const byWeek = new Map<number, TaskLine[]>();
      for (let week = fromWeek; week <= PLAN_WEEKS; week++) {
        byWeek.set(week, goal.upcoming.filter((t) => t.week === week).slice(0, room(week)));
      }
      const overdue = [...goal.overdue];
      for (let week = fromWeek; week <= PLAN_WEEKS && overdue.length; week++) {
        if (byWeek.get(week)!.length < room(week)) byWeek.get(week)!.push({ ...overdue.shift()!, week });
      }
      for (let week = fromWeek; week <= PLAN_WEEKS; week++) {
        if (byWeek.get(week)!.length + done(week) === 0) {
          byWeek.get(week)!.push({ week, title: `Неделя ${week}: наверстать пропущенное` });
        }
      }
      return {
        goalIndex: goal.index,
        comment: "Тестовая корректировка (AI_MOCK=1): просроченные задачи разнесены по ближайшим неделям.",
        milestones: goal.milestones.filter((m) => m.month >= monthForWeek(fromWeek)),
        tasks: [...byWeek.values()].flat(),
      };
    }),
  };
}
