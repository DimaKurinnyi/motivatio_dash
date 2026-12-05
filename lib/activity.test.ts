import { describe, expect, it } from "vitest";
import { heatLevel, mergeVersions, planHeatmap, streak, type ActivityByDay } from "@/lib/activity";

const days = (...dates: string[]): ActivityByDay =>
  Object.fromEntries(dates.map((date) => [date, { tasks: 1, habits: 0 }]));

describe("streak", () => {
  it("counts the run up to today", () => {
    expect(streak(days("2026-12-03", "2026-12-04", "2026-12-05"), "2026-12-05")).toEqual({
      current: 3,
      best: 3,
      todayDone: true,
    });
  });

  it("keeps the run alive until today ends", () => {
    expect(streak(days("2026-12-03", "2026-12-04"), "2026-12-05")).toEqual({ current: 2, best: 2, todayDone: false });
  });

  it("breaks after a day without actions", () => {
    expect(streak(days("2026-12-01", "2026-12-02", "2026-12-03"), "2026-12-05").current).toBe(0);
  });

  it("runs on across the change of week and of month", () => {
    // Plan weeks start on the plan's first day; calendar weeks on Monday. Neither should break it.
    const run = days("2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02");
    expect(streak(run, "2026-12-02")).toEqual({ current: 5, best: 5, todayDone: true });
  });

  it("finds the best run apart from the current one", () => {
    const activity = days("2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-12-04", "2026-12-05");
    expect(streak(activity, "2026-12-05")).toMatchObject({ current: 2, best: 4 });
  });

  it("ignores empty days and days after today", () => {
    const activity = { ...days("2026-12-04", "2026-12-06"), "2026-12-05": { tasks: 0, habits: 0 } };
    expect(streak(activity, "2026-12-05")).toEqual({ current: 1, best: 1, todayDone: false });
  });
});

describe("mergeVersions", () => {
  it("takes the busiest version of each day instead of adding copies up", () => {
    const before = { "2026-12-01": { tasks: 3, habits: 1 }, "2026-12-02": { tasks: 1, habits: 0 } };
    const after = { "2026-12-01": { tasks: 2, habits: 1 }, "2026-12-03": { tasks: 2, habits: 0 } };
    expect(mergeVersions([before, after])).toEqual({
      "2026-12-01": { tasks: 3, habits: 1 },
      "2026-12-02": { tasks: 1, habits: 0 },
      "2026-12-03": { tasks: 2, habits: 0 },
    });
  });
});

describe("planHeatmap", () => {
  it("lays out 26 weeks from the plan start, marking today and the future", () => {
    const grid = planHeatmap("2026-12-03", "2026-12-05", { "2026-12-04": { tasks: 2, habits: 1 } });
    expect(grid).toHaveLength(26);
    expect(grid[0].map((c) => c.date)).toEqual([
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
    ]);
    expect(grid[0][1]).toMatchObject({ count: 3, future: false, today: false });
    expect(grid[0][2]).toMatchObject({ today: true, future: false });
    expect(grid[0][3].future).toBe(true);
    expect(grid[25][6].date).toBe("2027-06-02");
  });
});

describe("heatLevel", () => {
  it("caps at 4", () => {
    expect([0, 1, 2, 3, 4, 9].map(heatLevel)).toEqual([0, 1, 2, 3, 4, 4]);
  });
});
