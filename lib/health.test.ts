import { describe, expect, it } from "vitest";
import { parseDateKey } from "@/lib/dates";
import {
  EMPTY_VALUES,
  editableDate,
  fillDays,
  healthValuesSchema,
  parseNumberInput,
  summarize,
  workoutSchema,
  type HealthDayView,
} from "@/lib/health";

const day = (date: string, values: Partial<HealthDayView> = {}): HealthDayView => ({
  date,
  ...EMPTY_VALUES,
  activeCalories: null,
  workouts: [],
  ...values,
});
const d = (key: string) => parseDateKey(key)!;

describe("summarize", () => {
  it("averages each value over the days that have it", () => {
    const summary = summarize([
      day("2026-12-01", { caloriesIn: 2000, steps: 6000 }),
      day("2026-12-02", { caloriesIn: 2400 }),
      day("2026-12-03"),
    ]);
    expect(summary.caloriesIn).toBe(2200);
    expect(summary.steps).toBe(6000);
    expect(summary.sleepHours).toBeNull();
    expect(summary.loggedDays).toBe(2);
  });

  it("totals workouts and takes the latest weight", () => {
    const summary = summarize([
      day("2026-12-03", { weight: 79.4 }),
      day("2026-12-01", {
        weight: 80.2,
        workouts: [
          { id: "a", type: "RUN", minutes: 30, caloriesOut: 300, imported: false },
          { id: "b", type: "STRENGTH", minutes: 45, caloriesOut: null, imported: false },
        ],
      }),
    ]);
    expect(summary.workouts).toBe(2);
    expect(summary.workoutMinutes).toBe(75);
    expect(summary.caloriesOut).toBe(300);
    expect(summary.weight).toEqual({ value: 79.4, date: "2026-12-03" });
  });

  it("counts a day with only a workout as logged", () => {
    expect(summarize([day("2026-12-01", { workouts: [{ id: "a", type: "WALK", minutes: 20, caloriesOut: null, imported: false }] })]).loggedDays).toBe(1);
  });
});

describe("fillDays", () => {
  it("gives one entry per day, oldest first, keeping stored days", () => {
    const filled = fillDays([day("2026-12-02", { steps: 5000 })], d("2026-11-30"), d("2026-12-02"));
    expect(filled.map((x) => x.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(filled[2].steps).toBe(5000);
    expect(filled[0]).toEqual(day("2026-11-30"));
  });
});

describe("editableDate", () => {
  const today = d("2026-12-11");

  it("accepts today and the last 30 days", () => {
    expect(editableDate("2026-12-11", today)).toEqual(today);
    expect(editableDate("2026-11-12", today)).toEqual(d("2026-11-12"));
  });

  it("rejects the future, older days and bad keys", () => {
    expect(editableDate("2026-12-12", today)).toBeNull();
    expect(editableDate("2026-11-11", today)).toBeNull();
    expect(editableDate("2026-02-30", today)).toBeNull();
    expect(editableDate("вчера", today)).toBeNull();
  });
});

describe("parseNumberInput", () => {
  it("reads commas, spaces and blanks", () => {
    expect(parseNumberInput("7,5")).toBe(7.5);
    expect(parseNumberInput(" 12 000 ")).toBe(12000);
    expect(parseNumberInput("")).toBeNull();
    expect(parseNumberInput("много")).toBeNaN();
  });
});

describe("schemas", () => {
  it("accepts an empty check-in and rejects values out of range", () => {
    expect(healthValuesSchema.safeParse(EMPTY_VALUES).success).toBe(true);
    expect(healthValuesSchema.safeParse({ ...EMPTY_VALUES, sleepHours: 25 }).success).toBe(false);
    expect(healthValuesSchema.safeParse({ ...EMPTY_VALUES, steps: 100.5 }).success).toBe(false);
    expect(healthValuesSchema.safeParse({ ...EMPTY_VALUES, energy: 6 }).success).toBe(false);
  });

  it("needs a known workout type and minutes", () => {
    expect(workoutSchema.safeParse({ type: "RUN", minutes: 30, caloriesOut: null }).success).toBe(true);
    expect(workoutSchema.safeParse({ type: "DANCE", minutes: 30, caloriesOut: null }).success).toBe(false);
    expect(workoutSchema.safeParse({ type: "RUN", minutes: 0, caloriesOut: null }).success).toBe(false);
  });
});
