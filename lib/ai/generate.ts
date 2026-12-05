import "server-only";
import { openai } from "@ai-sdk/openai";
import { APICallError, generateText, LoadAPIKeyError, Output, RetryError } from "ai";
import type { z } from "zod";
import { describeIssues } from "@/lib/ai/schemas";
import { db } from "@/lib/db";

export const DAILY_GENERATION_LIMIT = 10;
const DEFAULT_MODEL = "gpt-6-astra";

export class AiLimitError extends Error {
  constructor() {
    super(`Лимит: не больше ${DAILY_GENERATION_LIMIT} генераций в сутки. Попробуй позже.`);
  }
}

export class AiGenerationError extends Error {
  constructor(public readonly issues: string[]) {
    super("ИИ не смог собрать корректный ответ.");
  }
}

/** The provider refused or never answered: no credits, bad key, outage, network. */
export class AiUnavailableError extends Error {
  constructor() {
    super("ИИ-сервис сейчас недоступен. Попробуй позже.");
  }
}

export function isAiMock(): boolean {
  return process.env.AI_MOCK === "1";
}

type GenerateOptions<T> = {
  userId: string;
  kind: "questions" | "plan" | "replace-questions" | "replace-plan" | "replan";
  promptVersion: string;
  system: string;
  prompt: string;
  /** Structure sent to the model. */
  modelSchema: z.ZodType<T>;
  /** Full check of the answer: counts, ranges, cross-field rules. */
  strictSchema: z.ZodType<T>;
  /** Answer used instead of the model when AI_MOCK=1. */
  mock: () => T;
};

/**
 * Calls the model for a JSON answer and checks it with Zod. If the answer is invalid it retries once,
 * telling the model what was wrong; a second invalid answer throws AiGenerationError.
 * A provider failure throws AiUnavailableError at once: the SDK has already retried transient ones.
 * A call counts toward the user's daily limit once the model has answered, valid or not;
 * refused requests cost nothing and don't count.
 */
export async function generateChecked<T>(options: GenerateOptions<T>): Promise<{ data: T; raw: unknown }> {
  const { userId, kind, promptVersion } = options;
  await assertWithinDailyLimit(userId);

  const usage = { modelAnswered: false };
  let ok = false;
  try {
    const result = await generateWithRetry(options, usage);
    ok = true;
    return result;
  } finally {
    if (usage.modelAnswered) await db.aiCall.create({ data: { userId, kind, promptVersion, ok } });
  }
}

async function generateWithRetry<T>(
  options: GenerateOptions<T>,
  usage: { modelAnswered: boolean },
): Promise<{ data: T; raw: unknown }> {
  let issues: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    const prompt = issues.length
      ? `${options.prompt}\n\nПредыдущий ответ не прошёл проверку:\n${issues.map((i) => `- ${i}`).join("\n")}\nИсправь это и верни полный ответ заново.`
      : options.prompt;

    let raw: unknown;
    try {
      raw = isAiMock()
        ? options.mock()
        : (
            await generateText({
              model: openai(process.env.OPENAI_MODEL || DEFAULT_MODEL),
              system: options.system,
              prompt,
              output: Output.object({ schema: options.modelSchema }),
            })
          ).output;
    } catch (error) {
      const providerFailure = describeProviderFailure(error);
      if (providerFailure) {
        console.error(`[ai:${options.kind}] ${providerFailure}`);
        throw new AiUnavailableError();
      }
      usage.modelAnswered = true;
      issues = ["Ответ не удалось разобрать как JSON по схеме"];
      console.warn(`[ai:${options.kind}] attempt ${attempt} unparseable:`, error instanceof Error ? error.message : error);
      continue;
    }
    usage.modelAnswered = true;

    const parsed = options.strictSchema.safeParse(raw);
    if (parsed.success) return { data: parsed.data, raw };
    issues = describeIssues(parsed.error);
    console.warn(`[ai:${options.kind}] attempt ${attempt} invalid`, issues);
  }

  throw new AiGenerationError(issues);
}

/** One log line for an error that came from the provider, or null if the model answered. */
export function describeProviderFailure(error: unknown): string | null {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (LoadAPIKeyError.isInstance(cause)) return "OPENAI_API_KEY is not set";
  if (!APICallError.isInstance(cause)) return null;
  const code = (cause.data as { error?: { code?: unknown } } | undefined)?.error?.code;
  const status = cause.statusCode ?? "network error";
  return `OpenAI ${status}${typeof code === "string" ? ` ${code}` : ""}: ${cause.message}`;
}

async function assertWithinDailyLimit(userId: string) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const count = await db.aiCall.count({ where: { userId, createdAt: { gte: since } } });
  if (count >= DAILY_GENERATION_LIMIT) throw new AiLimitError();
}

/** JSON body for a failed AI route. */
export function aiErrorResponse(error: unknown): Response {
  if (error instanceof AiLimitError) {
    return Response.json({ error: error.message }, { status: 429 });
  }
  if (error instanceof AiGenerationError) {
    return Response.json({ error: error.message }, { status: 502 });
  }
  if (error instanceof AiUnavailableError) {
    return Response.json({ error: error.message }, { status: 503 });
  }
  console.error(error);
  return Response.json({ error: "Что-то пошло не так. Попробуй ещё раз." }, { status: 500 });
}
