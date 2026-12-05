import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { generateChecked } from "@/lib/ai/generate";
import { mockReplan } from "@/lib/ai/mock";
import { REPLAN_PROMPT_VERSION, replanPrompt, replanSystem, type GoalFacts } from "@/lib/ai/prompts/replan";
import { replanModelSchema, replanStrictSchema } from "@/lib/ai/schemas";
import { addDays, monthForWeek, planPosition, toDateKey } from "@/lib/dates";
import { db } from "@/lib/db";
import { getJournal } from "@/lib/journal";
import { diffGoal, type ProposalData, type TaskLine } from "@/lib/replan";
import { getToday } from "@/lib/today";

export class ReplanStateError extends Error {}

export const REPLAN_NOTE_MAX_LENGTH = 500;

/** The active plan with what a correction needs; `goalId` narrows it to one goal. */
export async function loadReplanContext(userId: string, goalId: string | null) {
  const today = await getToday();
  const plan = await db.plan.findFirst({
    where: { userId, status: "ACTIVE" },
    include: {
      goals: {
        orderBy: { order: "asc" },
        include: {
          milestones: { orderBy: { month: "asc" }, include: { tasks: { orderBy: [{ week: "asc" }, { id: "asc" }] } } },
          metricLogs: { orderBy: [{ date: "desc" }, { id: "desc" }], take: 1 },
          habitLogs: { where: { date: { gte: addDays(today, -13) } }, select: { id: true } },
        },
      },
    },
  });
  if (!plan) throw new ReplanStateError("Нет активного плана.");
  const position = planPosition(plan.startDate, today);
  if (position.finished) throw new ReplanStateError("План уже завершён — корректировать нечего. Начни новый план.");
  const goals = goalId ? plan.goals.filter((g) => g.id === goalId) : plan.goals;
  if (goals.length === 0) throw new ReplanStateError("Цель не найдена — обнови страницу.");

  const fromWeek = position.week;
  const fromMonth = monthForWeek(fromWeek);
  const scoped = goals.map((goal) => {
    const tasks = goal.milestones.flatMap((m) => m.tasks);
    const undone = tasks.filter((t) => !t.doneAt).map((t): TaskLine => ({ week: t.week, title: t.title }));
    const facts: GoalFacts = {
      index: goal.order,
      title: goal.title,
      type: goal.type.toLowerCase(),
      successCriteria: goal.successCriteria,
      weeklyHours: goal.weeklyHours,
      doneCount: tasks.filter((t) => t.doneAt).length,
      totalCount: tasks.length,
      overdue: undone.filter((t) => t.week < fromWeek),
      upcoming: undone.filter((t) => t.week >= fromWeek),
      doneAhead: tasks.filter((t) => t.doneAt && t.week >= fromWeek).map((t) => ({ week: t.week, title: t.title })),
      milestones: goal.milestones.filter((m) => m.month >= fromMonth).map((m) => ({ month: m.month, title: m.title })),
      metric:
        goal.metricStart !== null && goal.metricTarget !== null
          ? {
              unit: goal.metricUnit ?? "",
              start: goal.metricStart,
              target: goal.metricTarget,
              last: goal.metricLogs[0]?.value ?? null,
            }
          : null,
      habit: goal.habitTitle
        ? { title: goal.habitTitle, perWeek: goal.habitPerWeek ?? 7, lastTwoWeeks: goal.habitLogs.length }
        : null,
    };
    return { goal, tasks, undone, facts };
  });

  return { plan, today, fromWeek, scoped, fingerprint: planFingerprint(goals) };
}

type FingerprintGoal = {
  milestones: {
    id: string;
    title: string;
    tasks: { id: string; week: number; title: string; doneAt: Date | null }[];
  }[];
};

/** Everything applying a proposal would touch: once any of it changes, the proposal is stale. */
export function planFingerprint(goals: FingerprintGoal[]): string {
  return createHash("sha256")
    .update(
      goals
        .flatMap((goal) =>
          goal.milestones.flatMap((m) => [
            `m|${m.id}|${m.title}`,
            ...m.tasks.map((t) => `t|${t.id}|${t.week}|${t.title}|${t.doneAt ? 1 : 0}`),
          ]),
        )
        .sort()
        .join("\n"),
    )
    .digest("hex");
}

/** Asks the AI for the rest of the plan of the goals in scope and keeps it as the user's proposal. */
export async function generateReplan(
  userId: string,
  input: { goalId: string | null; note: string | null },
): Promise<ProposalData> {
  const { plan, today, fromWeek, scoped, fingerprint } = await loadReplanContext(userId, input.goalId);
  const journal = await getJournal(userId, { since: addDays(today, -7), take: 7 });
  const facts = scoped.map((s) => s.facts);
  const doneAhead = Object.fromEntries(
    facts.map((g) => [
      g.index,
      g.doneAhead.reduce<Record<number, number>>((acc, t) => ({ ...acc, [t.week]: (acc[t.week] ?? 0) + 1 }), {}),
    ]),
  );

  const { data } = await generateChecked({
    userId,
    kind: "replan",
    promptVersion: REPLAN_PROMPT_VERSION,
    system: replanSystem(fromWeek),
    prompt: replanPrompt({
      today: toDateKey(today),
      fromWeek,
      weeklyHours: plan.weeklyHours,
      note: input.note,
      journal,
      goals: facts,
    }),
    modelSchema: replanModelSchema,
    strictSchema: replanStrictSchema({ goalIndexes: facts.map((g) => g.index), fromWeek, doneAhead }),
    mock: () => mockReplan(facts, fromWeek),
  });

  const proposal: ProposalData = {
    goals: scoped.map(({ goal, undone, facts }) => {
      const answer = data.goals.find((g) => g.goalIndex === goal.order)!;
      const tasks = answer.tasks.map((t) => ({ week: t.week, title: t.title.trim() })).sort((a, b) => a.week - b.week);
      const milestones = answer.milestones.map((m) => ({ month: m.month, title: m.title.trim() }));
      return {
        goalId: goal.id,
        goalIndex: goal.order,
        title: goal.title,
        comment: answer.comment.trim(),
        milestones,
        tasks,
        diff: diffGoal(undone, tasks, { before: facts.milestones, after: milestones }),
      };
    }),
  };

  const stored = {
    planId: plan.id,
    goalId: input.goalId,
    note: input.note,
    fromWeek,
    fingerprint,
    data: proposal as unknown as Prisma.InputJsonValue,
  };
  await db.planProposal.upsert({ where: { userId }, update: stored, create: { userId, ...stored } });
  return proposal;
}
