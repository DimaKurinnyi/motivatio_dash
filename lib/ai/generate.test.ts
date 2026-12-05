import { APICallError, RetryError } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const { generateText, aiCallCreate } = vi.hoisted(() => ({ generateText: vi.fn(), aiCallCreate: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@ai-sdk/openai", () => ({ openai: () => ({}) }));
vi.mock("ai", async (importOriginal) => ({ ...(await importOriginal<typeof import("ai")>()), generateText }));
vi.mock("@/lib/db", () => ({ db: { aiCall: { count: async () => 0, create: aiCallCreate } } }));

import { AiGenerationError, AiUnavailableError, describeProviderFailure, generateChecked } from "@/lib/ai/generate";

// The shape OpenAI returns when the account is out of credits, after the SDK's own retries.
const noCredits = new RetryError({
  message: "Failed after 3 attempts",
  reason: "maxRetriesExceeded",
  errors: [
    new APICallError({
      message: "You have no credits remaining.",
      url: "https://api.openai.com/v1/responses",
      requestBodyValues: {},
      statusCode: 429,
      data: { error: { code: "credit_balance_exhausted", type: "insufficient_quota" } },
      isRetryable: true,
    }),
  ],
});

const options = {
  userId: "user-1",
  kind: "questions" as const,
  promptVersion: "test@1",
  system: "system",
  prompt: "prompt",
  modelSchema: z.object({ n: z.number() }),
  strictSchema: z.object({ n: z.number().min(1) }),
  mock: () => ({ n: 1 }),
};

beforeEach(() => {
  delete process.env.AI_MOCK;
  generateText.mockReset();
  aiCallCreate.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("describeProviderFailure", () => {
  it("summarises an OpenAI refusal in one line", () => {
    expect(describeProviderFailure(noCredits)).toBe("OpenAI 429 credit_balance_exhausted: You have no credits remaining.");
  });

  it("returns null when the model answered", () => {
    expect(describeProviderFailure(new Error("No object generated"))).toBeNull();
  });
});

describe("generateChecked", () => {
  it("stops at a provider failure without retrying or using up the limit", async () => {
    generateText.mockRejectedValue(noCredits);
    await expect(generateChecked(options)).rejects.toBeInstanceOf(AiUnavailableError);
    expect(generateText).toHaveBeenCalledTimes(1);
    expect(aiCallCreate).not.toHaveBeenCalled();
  });

  it("retries an invalid answer once with the issues, and counts the call", async () => {
    generateText.mockResolvedValueOnce({ output: { n: 0 } }).mockResolvedValueOnce({ output: { n: 2 } });
    await expect(generateChecked(options)).resolves.toMatchObject({ data: { n: 2 } });
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(generateText.mock.calls[1][0].prompt).toContain("Предыдущий ответ не прошёл проверку");
    expect(aiCallCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ ok: true }) });
  });

  it("gives up after two unparseable answers and counts the failed call", async () => {
    generateText.mockRejectedValue(new Error("No object generated"));
    await expect(generateChecked(options)).rejects.toBeInstanceOf(AiGenerationError);
    expect(generateText).toHaveBeenCalledTimes(2);
    expect(aiCallCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ ok: false }) });
  });
});
