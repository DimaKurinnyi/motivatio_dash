import { aiErrorResponse } from "@/lib/ai/generate";
import { generateReplacementPlan, ReplaceStateError } from "@/lib/ai/replace";
import { getUserId } from "@/lib/session";

export const maxDuration = 300;

// The new goal of a replacement + answers → its plan from the current week, kept as a draft.
export async function POST() {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Нужно войти" }, { status: 401 });

  try {
    return Response.json({ draft: await generateReplacementPlan(userId) });
  } catch (error) {
    if (error instanceof ReplaceStateError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return aiErrorResponse(error);
  }
}
