import { aiErrorResponse } from "@/lib/ai/generate";
import { ensureQuestions, OnboardingStateError } from "@/lib/ai/flows";
import { getUserId } from "@/lib/session";

export const maxDuration = 300;

// Goals → goal types and clarifying questions.
export async function POST() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Нужно войти" }, { status: 401 });

  try {
    return Response.json({ questions: await ensureQuestions(userId) });
  } catch (error) {
    if (error instanceof OnboardingStateError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return aiErrorResponse(error);
  }
}
