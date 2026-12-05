// Correcting the rest of a running plan with AI: shared by the server and the review screen.

export type TaskLine = { week: number; title: string };

export type GoalDiff = {
  kept: TaskLine[];
  moved: { title: string; from: number; to: number }[];
  added: TaskLine[];
  removed: TaskLine[];
  renamedStages: { month: number; from: string; to: string }[];
};

/** A proposal for one goal, as stored and shown before it is applied. */
export type GoalProposal = {
  goalId: string;
  goalIndex: number;
  title: string;
  comment: string;
  milestones: { month: number; title: string }[];
  tasks: TaskLine[];
  diff: GoalDiff;
};

export type ProposalData = { goals: GoalProposal[] };

const normalize = (title: string) => title.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * What a proposal changes in a goal. `before` is every undone task of the goal (overdue ones too:
 * the proposal replaces all of them); done tasks never change. A task the proposal keeps under the
 * same text is "kept" in its week, or "moved" to another one.
 */
export function diffGoal(
  before: TaskLine[],
  after: TaskLine[],
  stages: { before: { month: number; title: string }[]; after: { month: number; title: string }[] },
): GoalDiff {
  const left = [...before];
  const kept: TaskLine[] = [];
  const unmatched: TaskLine[] = [];
  for (const task of after) {
    const i = left.findIndex((t) => normalize(t.title) === normalize(task.title) && t.week === task.week);
    if (i >= 0) kept.push(left.splice(i, 1)[0]);
    else unmatched.push(task);
  }
  const moved: GoalDiff["moved"] = [];
  const added: TaskLine[] = [];
  for (const task of unmatched) {
    const i = left.findIndex((t) => normalize(t.title) === normalize(task.title));
    if (i >= 0) moved.push({ title: task.title, from: left.splice(i, 1)[0].week, to: task.week });
    else added.push(task);
  }

  const oldTitles = new Map(stages.before.map((m) => [m.month, m.title]));
  const renamedStages = stages.after.flatMap((m) => {
    const from = oldTitles.get(m.month);
    return from !== undefined && normalize(from) !== normalize(m.title) ? [{ month: m.month, from, to: m.title }] : [];
  });

  const byWeek = (a: TaskLine, b: TaskLine) => a.week - b.week;
  return {
    kept: kept.sort(byWeek),
    moved: moved.sort((a, b) => a.to - b.to),
    added: added.sort(byWeek),
    removed: left.sort(byWeek),
    renamedStages,
  };
}

export function changeCount(diff: GoalDiff): number {
  return diff.moved.length + diff.added.length + diff.removed.length + diff.renamedStages.length;
}
