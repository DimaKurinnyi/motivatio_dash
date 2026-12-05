import { describe, expect, it } from "vitest";
import {
  MONTH_WEEKS,
  monthForWeek,
  parseDateKey,
  planPosition,
  PLAN_WEEKS,
  todayInTimeZone,
  toDateKey,
  weekRange,
} from "@/lib/dates";

const day = (key: string) => parseDateKey(key)!;

describe("MONTH_WEEKS", () => {
  it("covers weeks 1..26 without gaps or overlaps", () => {
    const weeks = MONTH_WEEKS.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
    expect(weeks).toEqual(Array.from({ length: PLAN_WEEKS }, (_, i) => i + 1));
  });

  it("maps weeks to month-stages", () => {
    expect(monthForWeek(1)).toBe(1);
    expect(monthForWeek(4)).toBe(1);
    expect(monthForWeek(5)).toBe(2);
    expect(monthForWeek(26)).toBe(6);
  });
});

describe("planPosition", () => {
  const start = day("2026-12-04");

  it("starts at day 1, week 1, month 1", () => {
    expect(planPosition(start, start)).toEqual({ day: 1, week: 1, month: 1, finished: false });
  });

  it("moves to week 2 on day 8", () => {
    expect(planPosition(start, day("2026-12-11"))).toMatchObject({ day: 8, week: 2 });
  });

  it("crosses the year boundary", () => {
    expect(planPosition(start, day("2027-01-01"))).toMatchObject({ day: 29, week: 5, month: 2 });
  });

  it("ends on day 182 and stays there", () => {
    expect(planPosition(start, day("2027-06-03"))).toEqual({ day: 182, week: 26, month: 6, finished: false });
    expect(planPosition(start, day("2027-09-01"))).toMatchObject({ day: 182, week: 26, finished: true });
  });
});

describe("weekRange", () => {
  it("returns the 7 calendar days of a plan week", () => {
    const [from, to] = weekRange(day("2026-12-04"), 2);
    expect([toDateKey(from), toDateKey(to)]).toEqual(["2026-12-11", "2026-12-17"]);
  });
});

describe("todayInTimeZone", () => {
  it("uses the calendar date of the given zone", () => {
    const now = new Date("2026-12-04T23:30:00Z");
    expect(toDateKey(todayInTimeZone("UTC", now))).toBe("2026-12-04");
    expect(toDateKey(todayInTimeZone("Europe/Warsaw", now))).toBe("2026-12-05");
    expect(toDateKey(todayInTimeZone("America/New_York", now))).toBe("2026-12-04");
  });
});

describe("parseDateKey", () => {
  it("rejects malformed and impossible dates", () => {
    expect(parseDateKey("2026-02-30")).toBeNull();
    expect(parseDateKey("04.12.2026")).toBeNull();
    expect(toDateKey(parseDateKey("2026-02-28")!)).toBe("2026-02-28");
  });
});
