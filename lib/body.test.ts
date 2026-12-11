import { describe, expect, it } from "vitest";
import { ageFrom, bodyGoalKind, calorieTarget, isBodyWeightGoal, mergeWeighIns, weightTrend, type CalorieInput } from "@/lib/body";

const goal = (title: string, start: number, target: number, unit = "кг", bodyWeight: boolean | null = null) => ({
  type: "METRIC",
  title,
  metricUnit: unit,
  metricStart: start,
  metricTarget: target,
  bodyWeight,
});

describe("body-weight goals", () => {
  it("recognises losing and gaining weight", () => {
    expect(bodyGoalKind(goal("Сбросить 10 кг", 80, 70))).toBe("LOSE");
    expect(bodyGoalKind(goal("Похудеть к лету", 95, 85))).toBe("LOSE");
    expect(bodyGoalKind(goal("Набрать мышечную массу", 65, 72))).toBe("GAIN");
  });

  it("leaves lifting and other kg goals alone", () => {
    expect(isBodyWeightGoal(goal("Жим лёжа 100 кг", 70, 100))).toBe(false);
    expect(isBodyWeightGoal(goal("Рабочий вес в приседе 120 кг", 90, 120))).toBe(false);
    expect(isBodyWeightGoal(goal("Сбросить 10 кг", 80, 70, "км"))).toBe(false);
    expect(isBodyWeightGoal({ ...goal("Сбросить 10 кг", 80, 70), type: "HABIT" })).toBe(false);
  });

  it("follows the user's choice over the guess", () => {
    expect(isBodyWeightGoal(goal("Минус 10", 80, 70, "кг", true))).toBe(true);
    expect(isBodyWeightGoal(goal("Сбросить 10 кг", 80, 70, "кг", false))).toBe(false);
  });

  it("has no kind for a goal that keeps the weight", () => {
    expect(bodyGoalKind(goal("Держать вес", 75, 75))).toBeNull();
  });
});

describe("weightTrend", () => {
  it("averages the 7 days ending on the latest weigh-in", () => {
    const logs = [
      { date: "2026-11-30", value: 90 }, // older than the window
      { date: "2026-12-04", value: 81 },
      { date: "2026-12-08", value: 80 },
      { date: "2026-12-10", value: 82 },
    ];
    expect(weightTrend(logs)).toBe(81);
  });

  it("is null without weigh-ins", () => {
    expect(weightTrend([])).toBeNull();
  });
});

describe("calorieTarget", () => {
  const man: CalorieInput = {
    kind: "LOSE",
    sex: "MALE",
    age: 30,
    heightCm: 180,
    activity: "LIGHT",
    weight: 80,
    target: 70,
    weeksLeft: 26,
  };

  it("takes a deficit just big enough to reach the goal in time", () => {
    const result = calorieTarget(man);
    // BMR 10*80 + 6.25*180 - 5*30 + 5 = 1780; x1.375 = 2447.5
    expect(result.bmr).toBe(1780);
    expect(result.maintenance).toBe(2450);
    expect(result.neededRate).toBeCloseTo(10 / 26);
    // 0.385 kg a week = 423 kcal a day under maintenance
    expect(result.target).toBe(2020);
    expect(result.tooFast).toBe(false);
    expect(result.protein).toEqual([128, 160]);
  });

  it("caps an unsafe pace at 1% of body weight a week and says so", () => {
    const result = calorieTarget({ ...man, target: 60, weeksLeft: 8 });
    expect(result.tooFast).toBe(true);
    // 1% is 0.8 kg a week, 880 kcal under maintenance; the BMR floor stops it at 1780,
    // so the real pace is (2447.5 - 1780) * 7 / 7700 ≈ 0.61 kg a week.
    expect(result.target).toBe(1780);
    expect(result.plannedRate).toBeCloseTo(0.607, 2);
  });

  it("never goes below the floor", () => {
    const small: CalorieInput = { ...man, sex: "FEMALE", heightCm: 155, weight: 52, target: 45, activity: "SEDENTARY", weeksLeft: 4 };
    const result = calorieTarget(small);
    expect(result.target).toBeGreaterThanOrEqual(1200);
    expect(result.tooFast).toBe(true);
  });

  it("adds a surplus for gaining, capped at 0.5% a week", () => {
    const result = calorieTarget({ ...man, kind: "GAIN", weight: 65, target: 75, weeksLeft: 10 });
    expect(result.plannedRate).toBeCloseTo(0.325);
    expect(result.target).toBeGreaterThan(result.maintenance);
    expect(result.tooFast).toBe(true);
  });

  it("switches to maintenance once the goal is reached", () => {
    const result = calorieTarget({ ...man, weight: 69.5 });
    expect(result.reached).toBe(true);
    expect(result.target).toBe(result.maintenance);
    expect(result.tooFast).toBe(false);
  });
});

describe("ageFrom", () => {
  it("counts by calendar year", () => {
    expect(ageFrom(1996, "2026-12-11")).toBe(30);
  });
});

describe("weigh-ins by day", () => {
  it("counts a day once, with its last weigh-in", () => {
    expect(weightTrend([{ date: "2026-12-11", value: 80.6 }, { date: "2026-12-11", value: 80.4 }])).toBe(80.4);
  });

  it("merges the goal's entries with the diary, the diary winning", () => {
    const merged = mergeWeighIns(
      [{ date: "2026-12-10", value: 81 }, { date: "2026-12-11", value: 80.6 }],
      [{ date: "2026-12-09", value: 81.4 }, { date: "2026-12-11", value: 80.4 }],
    );
    expect(merged).toEqual([
      { date: "2026-12-09", value: 81.4 },
      { date: "2026-12-10", value: 81 },
      { date: "2026-12-11", value: 80.4 },
    ]);
  });
});
