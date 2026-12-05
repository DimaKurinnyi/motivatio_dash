import { describe, expect, it } from "vitest";
import { plural } from "@/lib/format";

const forms: [string, string, string] = ["задача", "задачи", "задач"];

describe("plural", () => {
  it("picks the Russian form by the number", () => {
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map((n) => plural(n, forms))).toEqual([
      "задача",
      "задачи",
      "задачи",
      "задач",
      "задач",
      "задач",
      "задач",
      "задача",
      "задачи",
      "задач",
      "задача",
      "задач",
    ]);
  });
});
