import { z } from "zod";
import { MONTH_WEEKS, monthForWeek, PLAN_MONTHS, PLAN_WEEKS } from "@/lib/dates";

// The model-facing schemas carry only structure: OpenAI strict mode accepts no optional
// fields and few constraints. Counts and ranges are checked by the strict schemas below,
// and a failed check triggers one retry with the errors fed back to the model.

export const goalTypeSchema = z.enum(["skill", "metric", "habit", "project"]);
export type AiGoalType = z.infer<typeof goalTypeSchema>;

const questionSchema = z.object({
  id: z.string(),
  text: z.string(),
  options: z.array(z.string()),
  allowFreeText: z.boolean(),
});
export type Question = z.infer<typeof questionSchema>;

// ---- Call 1: goal types and clarifying questions ----

export const questionsModelSchema = z.object({
  goals: z.array(
    z.object({
      index: z.number().int(),
      type: goalTypeSchema,
      normalizedTitle: z.string(),
      questions: z.array(questionSchema),
    }),
  ),
});
export type QuestionsResponse = z.infer<typeof questionsModelSchema>;

export const MAX_GOAL_QUESTIONS_TOTAL = 12;

export function questionsStrictSchema(goalCount: number) {
  return questionsModelSchema.superRefine((data, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (data.goals.length !== goalCount) {
      issue(`Нужно ровно ${goalCount} цели в goals, получено ${data.goals.length}`);
    }
    const indexes = data.goals.map((g) => g.index).sort();
    if (indexes.some((value, i) => value !== i)) {
      issue(`index целей должны быть 0..${goalCount - 1} без повторов`);
    }
    let total = 0;
    for (const goal of data.goals) {
      total += goal.questions.length;
      if (goal.questions.length < 3 || goal.questions.length > 5) {
        issue(`Цель ${goal.index}: нужно 3–5 вопросов, получено ${goal.questions.length}`);
      }
      if (goal.normalizedTitle.trim().length === 0) issue(`Цель ${goal.index}: пустой normalizedTitle`);
      for (const q of goal.questions) {
        if (q.text.trim().length === 0) issue(`Цель ${goal.index}: пустой текст вопроса`);
      }
    }
    if (total > MAX_GOAL_QUESTIONS_TOTAL) {
      issue(`Всего вопросов по целям ${total}, максимум ${MAX_GOAL_QUESTIONS_TOTAL}`);
    }
  });
}

// ---- Call 2: the 6-month plan (or one round of follow-up questions) ----

const followUpSchema = z.object({
  goalIndex: z.number().int(),
  text: z.string(),
  options: z.array(z.string()),
});
export type FollowUp = z.infer<typeof followUpSchema>;

export const planGoalSchema = z.object({
  title: z.string(),
  type: goalTypeSchema,
  successCriteria: z.string(),
  weeklyHours: z.number(),
  assumptions: z.array(z.string()),
  milestones: z.array(
    z.object({
      month: z.number().int(),
      title: z.string(),
      tasks: z.array(z.object({ week: z.number().int(), title: z.string() })),
    }),
  ),
  metric: z.object({ unit: z.string(), start: z.number(), target: z.number() }).nullable(),
  habit: z.object({ title: z.string(), timesPerWeek: z.number().int() }).nullable(),
});
export type PlanGoal = z.infer<typeof planGoalSchema>;

export const planModelSchema = z.object({
  followUps: z.array(followUpSchema),
  goals: z.array(planGoalSchema),
});
export type PlanResponse = z.infer<typeof planModelSchema>;

export function planStrictSchema(options: {
  goalCount: number;
  weeklyHoursBudget: number;
  allowFollowUps: boolean;
}) {
  const { goalCount, weeklyHoursBudget, allowFollowUps } = options;
  return planModelSchema.superRefine((data, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });

    if (data.followUps.length > 0) {
      if (!allowFollowUps) {
        issue("Уточняющие вопросы уже были, followUps должен быть пустым: составь план с допущениями");
        return;
      }
      const perGoal = new Set<number>();
      for (const f of data.followUps) {
        if (f.goalIndex < 0 || f.goalIndex >= goalCount) issue(`followUps: неверный goalIndex ${f.goalIndex}`);
        if (perGoal.has(f.goalIndex)) issue(`followUps: больше одного вопроса для цели ${f.goalIndex}`);
        perGoal.add(f.goalIndex);
      }
      return; // a follow-up round carries no plan
    }

    if (data.goals.length !== goalCount) {
      issue(`Нужно ровно ${goalCount} цели в goals, получено ${data.goals.length}`);
    }
    const hours = data.goals.reduce((sum, g) => sum + g.weeklyHours, 0);
    if (hours > weeklyHoursBudget) {
      issue(`Сумма weeklyHours ${hours} больше бюджета пользователя ${weeklyHoursBudget} ч/нед`);
    }

    data.goals.forEach((goal, gi) => checkPlanGoal(goal, `Цель ${gi} («${goal.title}»)`, issue, 1));
  });
}

// ---- Replacing one goal in a running plan: a plan for that goal from the current week ----

export function goalPlanStrictSchema(options: { fromWeek: number; weeklyHoursBudget: number }) {
  const { fromWeek, weeklyHoursBudget } = options;
  return planGoalSchema.superRefine((goal, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    checkPlanGoal(goal, `Цель «${goal.title}»`, issue, fromWeek);
    if (goal.weeklyHours > weeklyHoursBudget) {
      issue(`weeklyHours ${goal.weeklyHours} больше свободного бюджета ${weeklyHoursBudget} ч/нед`);
    }
  });
}

/**
 * One goal of a plan that runs from `fromWeek` to week 26: a stage for every month from the one
 * holding `fromWeek`, each task inside its month and not before `fromWeek`, 1–3 tasks every week.
 */
function checkPlanGoal(goal: PlanGoal, at: string, issue: (message: string) => void, fromWeek: number) {
  if (goal.title.trim().length === 0) issue(`${at}: пустой title`);
  if (goal.weeklyHours <= 0) issue(`${at}: weeklyHours должен быть больше 0`);
  if (goal.type === "metric" && goal.metric === null) issue(`${at}: для типа metric нужен metric`);
  if (goal.type === "habit" && goal.habit === null) issue(`${at}: для типа habit нужен habit`);
  if (goal.habit && (goal.habit.timesPerWeek < 1 || goal.habit.timesPerWeek > 7)) {
    issue(`${at}: habit.timesPerWeek должен быть 1..7`);
  }

  const firstMonth = monthForWeek(fromWeek);
  const months = goal.milestones.map((m) => m.month).sort((a, b) => a - b);
  if (months.length !== PLAN_MONTHS - firstMonth + 1 || months.some((m, i) => m !== firstMonth + i)) {
    issue(`${at}: нужно ровно ${PLAN_MONTHS - firstMonth + 1} этапов с month ${firstMonth}..${PLAN_MONTHS}`);
  }

  const perWeek = new Map<number, number>();
  for (const milestone of goal.milestones) {
    const range = MONTH_WEEKS[milestone.month - 1];
    for (const task of milestone.tasks) {
      if (task.title.trim().length === 0) issue(`${at}: пустое название задачи`);
      if (task.week < fromWeek || task.week > PLAN_WEEKS) {
        issue(`${at}: неделя ${task.week} вне диапазона ${fromWeek}..${PLAN_WEEKS}`);
      } else if (range && (task.week < range[0] || task.week > range[1])) {
        issue(`${at}: задача недели ${task.week} лежит в этапе месяца ${milestone.month} (недели ${range[0]}–${range[1]})`);
      }
      perWeek.set(task.week, (perWeek.get(task.week) ?? 0) + 1);
    }
  }
  for (let week = fromWeek; week <= PLAN_WEEKS; week++) {
    const count = perWeek.get(week) ?? 0;
    if (count < 1 || count > 3) issue(`${at}: на неделе ${week} ${count} задач, нужно 1–3`);
  }
}

// ---- Correcting a running plan from what was actually done ----

export const replanModelSchema = z.object({
  goals: z.array(
    z.object({
      goalIndex: z.number().int(),
      comment: z.string(),
      milestones: z.array(z.object({ month: z.number().int(), title: z.string() })),
      tasks: z.array(z.object({ week: z.number().int(), title: z.string() })),
    }),
  ),
});
export type ReplanResponse = z.infer<typeof replanModelSchema>;

/**
 * The new rest of the plan for the goals in scope: a stage per month from the current one, tasks for
 * weeks `fromWeek`..26. Done tasks stay in the plan, so a week's new tasks plus the ones already done
 * in it must come to 1–3.
 */
export function replanStrictSchema(options: {
  goalIndexes: number[];
  fromWeek: number;
  /** goalIndex → week → tasks of that week already done. */
  doneAhead: Record<number, Record<number, number>>;
}) {
  const { goalIndexes, fromWeek, doneAhead } = options;
  const firstMonth = monthForWeek(fromWeek);
  return replanModelSchema.superRefine((data, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const got = data.goals.map((g) => g.goalIndex).sort((a, b) => a - b);
    if (got.join() !== [...goalIndexes].sort((a, b) => a - b).join()) {
      issue(`Нужны цели с goalIndex ${goalIndexes.join(", ")}, каждая один раз; получено ${got.join(", ") || "ничего"}`);
    }
    for (const goal of data.goals) {
      const at = `Цель ${goal.goalIndex}`;
      if (goal.comment.trim().length === 0) issue(`${at}: пустой comment`);
      if (goal.comment.length > 400) issue(`${at}: comment длиннее 400 символов`);
      const months = goal.milestones.map((m) => m.month).sort((a, b) => a - b);
      if (months.length !== PLAN_MONTHS - firstMonth + 1 || months.some((m, i) => m !== firstMonth + i)) {
        issue(`${at}: нужно ровно ${PLAN_MONTHS - firstMonth + 1} этапов с month ${firstMonth}..${PLAN_MONTHS}`);
      }
      for (const m of goal.milestones) if (m.title.trim().length === 0) issue(`${at}: пустое название этапа`);

      const perWeek = new Map<number, number>();
      for (const task of goal.tasks) {
        if (task.title.trim().length === 0) issue(`${at}: пустое название задачи`);
        if (task.title.length > 120) issue(`${at}: задача «${task.title.slice(0, 30)}…» длиннее 120 символов`);
        if (task.week < fromWeek || task.week > PLAN_WEEKS) {
          issue(`${at}: неделя ${task.week} вне диапазона ${fromWeek}..${PLAN_WEEKS}`);
        }
        perWeek.set(task.week, (perWeek.get(task.week) ?? 0) + 1);
      }
      for (let week = fromWeek; week <= PLAN_WEEKS; week++) {
        const done = doneAhead[goal.goalIndex]?.[week] ?? 0;
        const count = perWeek.get(week) ?? 0;
        const max = Math.max(0, 3 - done);
        if (count > max || count + done < 1) {
          issue(
            `${at}: на неделе ${week} ${count} новых задач${done ? ` и ${done} уже сделано` : ""}; нужно ${done ? `не больше ${max} новых и всего 1–3` : "1–3"}`,
          );
        }
      }
    }
  });
}

/** Turns a Zod error into short lines the model can act on during the retry. */
export function describeIssues(error: z.ZodError, limit = 15): string[] {
  const lines = error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message));
  return lines.length > limit ? [...lines.slice(0, limit), `…и ещё ${lines.length - limit}`] : lines;
}
