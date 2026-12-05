import { describe, expect, it } from "vitest";
import { freeWeeklyHours } from "@/lib/replace";

describe("freeWeeklyHours", () => {
  it("is the plan budget minus the hours of the kept goals", () => {
    expect(freeWeeklyHours(10, [{ weeklyHours: 4 }, { weeklyHours: 3 }])).toBe(3);
  });

  it("counts a goal without stored hours as an even share", () => {
    expect(freeWeeklyHours(9, [{ weeklyHours: null }, { weeklyHours: 3 }])).toBe(3);
  });

  it("leaves at least one hour", () => {
    expect(freeWeeklyHours(5, [{ weeklyHours: 3 }, { weeklyHours: 3 }])).toBe(1);
  });
});
