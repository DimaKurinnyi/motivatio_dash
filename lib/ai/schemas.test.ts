import { describe, expect, it } from "vitest";
import { mockGoalPlan, mockPlan, mockQuestions } from "@/lib/ai/mock";
import { goalPlanStrictSchema, planStrictSchema, questionsStrictSchema, type PlanGoal, type PlanResponse } from "@/lib/ai/schemas";

const goals = ["Выучить основы электроники", "Сбросить 10 кг", "Бегать 3 раза в неделю"];

describe("questionsStrictSchema", () => {
  it("accepts the mock questions", () => {
    expect(questionsStrictSchema(3).safeParse(mockQuestions(goals)).success).toBe(true);
  });

  it("rejects more than 12 questions in total", () => {
    const data = mockQuestions(goals);
    data.goals[0].questions.push({ id: "q5", text: "Ещё?", options: [], allowFreeText: true });
    expect(questionsStrictSchema(3).safeParse(data).success).toBe(false);
  });
});

describe("planStrictSchema", () => {
  const typed = [
    { title: goals[0], type: "skill" as const },
    { title: goals[1], type: "metric" as const },
    { title: goals[2], type: "habit" as const },
  ];
  const schema = planStrictSchema({ goalCount: 3, weeklyHoursBudget: 5, allowFollowUps: true });
  const issues = (data: PlanResponse) => {
    const result = schema.safeParse(data);
    return result.success ? [] : result.error.issues.map((i) => i.message);
  };

  it("accepts the mock plan", () => {
    expect(issues(mockPlan(typed, 5))).toEqual([]);
  });

  it("rejects a week without tasks", () => {
    const plan = mockPlan(typed, 5);
    plan.goals[0].milestones[2].tasks = plan.goals[0].milestones[2].tasks.filter((t) => t.week !== 11);
    expect(issues(plan)).toContainEqual(expect.stringContaining("на неделе 11 0 задач"));
  });

  it("rejects a task outside its month-stage", () => {
    const plan = mockPlan(typed, 5);
    plan.goals[0].milestones[0].tasks.push({ week: 9, title: "Не в своём месяце" });
    expect(issues(plan)).toContainEqual(expect.stringContaining("лежит в этапе месяца 1"));
  });

  it("rejects hours over the budget", () => {
    const plan = mockPlan(typed, 5);
    plan.goals[0].weeklyHours = 10;
    expect(issues(plan)).toContainEqual(expect.stringContaining("больше бюджета"));
  });

  it("requires metric and habit details for those types", () => {
    const plan = mockPlan(typed, 5);
    plan.goals[1].metric = null;
    plan.goals[2].habit = null;
    expect(issues(plan)).toEqual(
      expect.arrayContaining([expect.stringContaining("нужен metric"), expect.stringContaining("нужен habit")]),
    );
  });

  it("accepts follow-ups instead of a plan only once", () => {
    const followUps: PlanResponse = { followUps: [{ goalIndex: 1, text: "Сколько весишь сейчас?", options: [] }], goals: [] };
    expect(issues(followUps)).toEqual([]);
    const secondRound = planStrictSchema({ goalCount: 3, weeklyHoursBudget: 5, allowFollowUps: false });
    expect(secondRound.safeParse(followUps).success).toBe(false);
  });
});

describe("goalPlanStrictSchema (a goal replaced mid-plan)", () => {
  // Week 11 is in month 3 (weeks 10–13): stages for months 3..6, tasks in weeks 11..26.
  const schema = goalPlanStrictSchema({ fromWeek: 11, weeklyHoursBudget: 2.5 });
  const issues = (goal: PlanGoal) => {
    const result = schema.safeParse(goal);
    return result.success ? [] : result.error.issues.map((i) => i.message);
  };
  const plan = () => mockGoalPlan({ title: "Подготовиться к полумарафону", type: "skill" }, 2, 11);

  it("accepts the mock plan from that week", () => {
    const goal = plan();
    expect(goal.milestones.map((m) => m.month)).toEqual([3, 4, 5, 6]);
    expect(Math.min(...goal.milestones.flatMap((m) => m.tasks.map((t) => t.week)))).toBe(11);
    expect(issues(goal)).toEqual([]);
  });

  it("rejects stages for months that have passed", () => {
    const goal = plan();
    goal.milestones.unshift({ month: 2, title: "Прошлый месяц", tasks: [] });
    expect(issues(goal)).toContainEqual(expect.stringContaining("ровно 4 этапов с month 3..6"));
  });

  it("rejects tasks before the start week", () => {
    const goal = plan();
    goal.milestones[0].tasks.push({ week: 10, title: "Уже прошло" });
    expect(issues(goal)).toContainEqual(expect.stringContaining("неделя 10 вне диапазона 11..26"));
  });

  it("rejects hours over what the old goal frees", () => {
    expect(issues({ ...plan(), weeklyHours: 3 })).toContainEqual(expect.stringContaining("больше свободного бюджета 2.5"));
  });
});
