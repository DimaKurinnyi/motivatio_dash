import { z } from "zod";
import { aiErrorResponse } from "@/lib/ai/generate";
import { generateReplan, REPLAN_NOTE_MAX_LENGTH, ReplanStateError } from "@/lib/ai/replan";
import { getUserId } from "@/lib/session";

export const maxDuration = 300;

const bodySchema = z.object({
  goalId: z.string().min(1).nullable(),
  note: z.string().trim().max(REPLAN_NOTE_MAX_LENGTH).nullable(),
});

// What was actually done → proposed changes to the rest of the plan (the whole plan or one goal).
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) return Response.json({ error: "Нужно войти" }, { status: 401 });
  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Неверный запрос" }, { status: 400 });

  try {
    const proposal = await generateReplan(userId, { goalId: body.data.goalId, note: body.data.note || null });
    return Response.json({ proposal });
  } catch (error) {
    if (error instanceof ReplanStateError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    return aiErrorResponse(error);
  }
}
