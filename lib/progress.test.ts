import { describe, expect, it } from "vitest";
import { expectedProgress, goalProgress, isBehind, metricProgress, overallProgress, toPercent } from "@/lib/progress";

const base = { tasksDone: 0, tasksTotal: 0, metricStart: null, metricTarget: null, metricLast: null };

describe("goalProgress", () => {
  it("is done tasks / all tasks", () => {
    expect(goalProgress({ ...base, type: "SKILL", tasksDone: 13, tasksTotal: 52 })).toBe(0.25);
    expect(goalProgress({ ...base, type: "PROJECT" })).toBe(0);
  });

  it("uses the latest value for a metric goal", () => {
    const goal = { ...base, type: "METRIC" as const, tasksDone: 50, tasksTotal: 52, metricStart: 80, metricTarget: 70 };
    expect(goalProgress({ ...goal, metricLast: 75 })).toBe(0.5);
    expect(goalProgress({ ...goal, metricLast: null })).toBe(0);
  });
});

describe("metricProgress", () => {
  it("works for decreasing and increasing targets", () => {
    expect(metricProgress(80, 70, 78)).toBeCloseTo(0.2);
    expect(metricProgress(0, 100000, 25000)).toBe(0.25);
  });

  it("clamps overshoot and moves in the wrong direction", () => {
    expect(metricProgress(80, 70, 65)).toBe(1);
    expect(metricProgress(80, 70, 85)).toBe(0);
  });
});

describe("overallProgress", () => {
  it("averages the goals", () => {
    expect(toPercent(overallProgress([0.5, 0.25, 0]))).toBe(25);
    expect(overallProgress([])).toBe(0);
  });
});

describe("expectedProgress", () => {
  const position = { week: 6, finished: false };

  it("is the share of tasks planned before this week", () => {
    expect(expectedProgress({ ...base, type: "SKILL", tasksTotal: 50, tasksDue: 10 }, position)).toBe(0.2);
    expect(expectedProgress({ ...base, type: "PROJECT", tasksDue: 0 }, { week: 1, finished: false })).toBe(0);
  });

  it("moves evenly over 26 weeks for a metric goal", () => {
    const goal = { ...base, type: "METRIC" as const, metricStart: 80, metricTarget: 70, tasksDue: 0 };
    expect(expectedProgress(goal, { week: 1, finished: false })).toBe(0);
    expect(expectedProgress(goal, { week: 14, finished: false })).toBe(0.5);
  });

  it("counts a metric goal added mid-plan from its own first week", () => {
    const goal = { ...base, type: "METRIC" as const, metricStart: 80, metricTarget: 70, tasksDue: 0, startWeek: 11 };
    expect(expectedProgress(goal, { week: 11, finished: false })).toBe(0);
    expect(expectedProgress(goal, { week: 19, finished: false })).toBe(0.5);
  });

  it("is 1 once the plan is over", () => {
    expect(expectedProgress({ ...base, type: "SKILL", tasksTotal: 50, tasksDue: 40 }, { week: 26, finished: true })).toBe(1);
  });
});

describe("isBehind", () => {
  it("allows one percentage point of slack", () => {
    expect(isBehind(0.2, 0.2)).toBe(false);
    expect(isBehind(0.195, 0.2)).toBe(false);
    expect(isBehind(0.1, 0.2)).toBe(true);
    expect(isBehind(0.5, 0.2)).toBe(false);
  });
});
