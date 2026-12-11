import { describe, expect, it } from "vitest";
import { ImportError, parseImport, toNumber, workoutType } from "@/lib/health-import";

const TODAY = "2026-12-12";

describe("parseImport", () => {
  it("reads one day with numbers", () => {
    expect(parseImport({ date: "2026-12-11", steps: 9400, activeCalories: 512.6, sleepHours: 7.25, weight: 80.64 }, TODAY)).toEqual([
      { date: "2026-12-11", steps: 9400, activeCalories: 513, sleepHours: 7.3, weight: 80.6 },
    ]);
  });

  it("reads localized text from a Shortcut", () => {
    const [day] = parseImport({ date: "2026-12-11T22:00:00+01:00", steps: "9 400", weight: "80,6 кг", sleepMinutes: "432" }, TODAY);
    expect(day).toEqual({ date: "2026-12-11", steps: 9400, weight: 80.6, sleepHours: 7.2 });
  });

  it("skips empty fields instead of clearing them", () => {
    expect(parseImport({ date: "2026-12-11", steps: "", weight: null }, TODAY)).toEqual([{ date: "2026-12-11" }]);
  });

  it("reads a Russian date", () => {
    expect(parseImport({ date: "1.12.2026 22:00" }, TODAY)).toEqual([{ date: "2026-12-01" }]);
  });

  it("takes today when no date comes", () => {
    expect(parseImport({ steps: "9 400 шагов" }, TODAY)).toEqual([{ date: TODAY, steps: 9400 }]);
  });

  it("reads several days", () => {
    expect(parseImport({ days: [{ date: "2026-12-10", steps: 1 }, { date: "2026-12-11", steps: 2 }] }, TODAY)).toHaveLength(2);
  });

  it("reads workouts with a stable id", () => {
    const [day] = parseImport({
      date: "2026-12-11",
      workouts: [
        { type: "Running", minutes: 31.6, calories: "320", id: "ABC-1" },
        { name: "Силовая тренировка", durationSeconds: 2700, start: "18:30" },
      ],
    }, TODAY);
    expect(day.workouts).toEqual([
      { type: "RUN", minutes: 32, caloriesOut: 320, externalId: "ah:ABC-1" },
      { type: "STRENGTH", minutes: 45, caloriesOut: null, externalId: "ah:2026-12-11|18:30|STRENGTH|45" },
    ]);
  });

  it("explains what is wrong", () => {
    expect(() => parseImport({ date: "вчера", steps: 100 }, TODAY)).toThrow(/нужна дата/);
    expect(() => parseImport({ date: "2026-12-11", steps: "много" }, TODAY)).toThrow(/steps: не число/);
    expect(() => parseImport({ date: "2026-12-11", sleepHours: 30 }, TODAY)).toThrow(/вне диапазона/);
    expect(() => parseImport({ date: "2026-12-11", workouts: [{ type: "Run" }] }, TODAY)).toThrow(/длительность/);
    expect(() => parseImport([1, 2], TODAY)).toThrow(ImportError);
  });
});

describe("toNumber", () => {
  it("finds the number in text", () => {
    expect(toNumber("12 345 шагов")).toBe(12345);
    expect(toNumber("7,5")).toBe(7.5);
    expect(toNumber("нет")).toBeNull();
    expect(toNumber(Number.NaN)).toBeNull();
  });
});

describe("workoutType", () => {
  it("maps Apple Health names", () => {
    expect(workoutType("Outdoor Walk")).toBe("WALK");
    expect(workoutType("Traditional Strength Training")).toBe("STRENGTH");
    expect(workoutType("Велосипед")).toBe("CYCLING");
    expect(workoutType("Pool Swim")).toBe("SWIM");
    expect(workoutType("Танцы")).toBe("OTHER");
  });
});
