import { aiErrorResponse } from "@/lib/ai/generate";
import { generatePlan, OnboardingStateError } from "@/lib/ai/flows";
import { hasActivePlan } from "@/lib/plan";
import { getUserId } from "@/lib/session";

export const maxDuration = 300;

// Goals + answers → a DRAFT plan, or one round of follow-up questions.
export async function POST() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Нужно войти" }, { status: 401 });
  if (await hasActivePlan(userId)) {
    return Response.json({ error: "План уже принят" }, { status: 409 });
  }

  try {
    return Response.json(await generatePlan(userId));
  } catch (error) {
    if (error instanceof OnboardingStateError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return aiErrorResponse(error);
  }
}
