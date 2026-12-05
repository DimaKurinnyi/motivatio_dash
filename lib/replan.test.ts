import { describe, expect, it } from "vitest";
import { mockReplan } from "@/lib/ai/mock";
import type { GoalFacts } from "@/lib/ai/prompts/replan";
import { replanStrictSchema, type ReplanResponse } from "@/lib/ai/schemas";
import { changeCount, diffGoal } from "@/lib/replan";

describe("diffGoal", () => {
  const stages = { before: [{ month: 3, title: "Схемы" }], after: [{ month: 3, title: "Схемы" }] };

  it("tells kept, moved, added and removed tasks apart", () => {
    const before = [
      { week: 9, title: "Купить мультиметр" },
      { week: 11, title: "Собрать делитель" },
      { week: 12, title: "Пройти урок 5" },
    ];
    const after = [
      { week: 11, title: "Собрать делитель" },
      { week: 11, title: "купить  мультиметр" },
      { week: 12, title: "Пройти урок 5, часть 1" },
    ];
    const diff = diffGoal(before, after, stages);
    expect(diff.kept).toEqual([{ week: 11, title: "Собрать делитель" }]);
    expect(diff.moved).toEqual([{ title: "купить  мультиметр", from: 9, to: 11 }]);
    expect(diff.added).toEqual([{ week: 12, title: "Пройти урок 5, часть 1" }]);
    expect(diff.removed).toEqual([{ week: 12, title: "Пройти урок 5" }]);
    expect(changeCount(diff)).toBe(3);
  });

  it("matches repeated titles one to one", () => {
    const before = [
      { week: 10, title: "Пробежка 5 км" },
      { week: 10, title: "Пробежка 5 км" },
    ];
    const diff = diffGoal(before, [{ week: 10, title: "Пробежка 5 км" }], stages);
    expect(diff.kept).toHaveLength(1);
    expect(diff.removed).toEqual([{ week: 10, title: "Пробежка 5 км" }]);
  });

  it("reports renamed stages", () => {
    const diff = diffGoal([], [], { before: stages.before, after: [{ month: 3, title: "Первые схемы на макетке" }] });
    expect(diff.renamedStages).toEqual([{ month: 3, from: "Схемы", to: "Первые схемы на макетке" }]);
  });
});

describe("replanStrictSchema and mockReplan", () => {
  // Week 24 is in month 6 (weeks 23–26).
  const facts: GoalFacts = {
    index: 1,
    title: "Сбросить 10 кг",
    type: "metric",
    successCriteria: "70 кг",
    weeklyHours: 3,
    doneCount: 30,
    totalCount: 45,
    overdue: [
      { week: 22, title: "Взвеситься" },
      { week: 23, title: "Пробежка 3 км" },
    ],
    upcoming: [
      { week: 24, title: "Пробежка 4 км" },
      { week: 25, title: "Пробежка 5 км" },
    ],
    doneAhead: [
      { week: 26, title: "Купить кроссовки" },
      { week: 26, title: "Записаться на забег" },
      { week: 26, title: "Составить меню" },
    ],
    milestones: [{ month: 6, title: "Финиш" }],
    metric: { unit: "кг", start: 80, target: 70, last: 74 },
    habit: null,
  };
  const schema = replanStrictSchema({ goalIndexes: [1], fromWeek: 24, doneAhead: { 1: { 26: 3 } } });
  const issues = (data: ReplanResponse) => {
    const result = schema.safeParse(data);
    return result.success ? [] : result.error.issues.map((i) => i.message);
  };

  it("accepts the mock: overdue tasks moved forward, a full week left alone", () => {
    const proposal = mockReplan([facts], 24);
    expect(issues(proposal)).toEqual([]);
    expect(proposal.goals[0].tasks).toEqual([
      { week: 24, title: "Пробежка 4 км" },
      { week: 24, title: "Взвеситься" },
      { week: 25, title: "Пробежка 5 км" },
      { week: 25, title: "Пробежка 3 км" },
    ]);
  });

  it("counts tasks already done toward the 3 a week", () => {
    const proposal = mockReplan([facts], 24);
    proposal.goals[0].tasks.push({ week: 26, title: "Лишняя" });
    expect(issues(proposal)).toContainEqual(expect.stringContaining("на неделе 26 1 новых задач и 3 уже сделано"));
  });

  it("rejects empty weeks, past weeks, missing stages and other goals", () => {
    const proposal: ReplanResponse = {
      goals: [
        { goalIndex: 1, comment: "ok", milestones: [], tasks: [{ week: 23, title: "Прошлая неделя" }] },
        { goalIndex: 2, comment: "лишняя", milestones: [{ month: 6, title: "x" }], tasks: [] },
      ],
    };
    expect(issues(proposal)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Нужны цели с goalIndex 1"),
        expect.stringContaining("нужно ровно 1 этапов с month 6..6"),
        expect.stringContaining("неделя 23 вне диапазона 24..26"),
        expect.stringContaining("на неделе 24 0 новых задач"),
      ]),
    );
  });
});
