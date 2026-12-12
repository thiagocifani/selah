// Reading plans: a list of chapters the reader goes through in order, with or without a daily goal.
// Pure functions and types only (no runtime imports), so scripts/plans.test.ts can run them
// without React. The plans themselves are in src/data/plans.ts.

/** One time through a plan. */
export type PlanRun = {
  /** When the reader started (ms since 1970). It also names the run when two phones compare notes. */
  startedAt: number;
  /** Chapters a day the reader set out to read; 0 for no goal. */
  perDay: number;
  /** Chapters read in this run, as "book-chapter". */
  done: string[];
  /** The last day a chapter of the plan was read, and how many were read that day. */
  day: string | null;
  dayCount: number;
  /** The reader stopped following the plan. Kept so that another phone does not bring it back. */
  removed?: boolean;
};

/** The reader's plans, by plan id. */
export type Plans = Record<string, PlanRun>;

/** Chapters a day the reader can choose from; 0 is "no goal". */
export const PACE_OPTIONS = [0, 1, 2, 3, 5] as const;

export type PlanStatus = {
  total: number;
  read: number;
  left: number;
  finished: boolean;
  readToday: number;
  /** Chapters still to read today to meet the goal; 0 with no goal, or once it is met. */
  dueToday: number;
  /** Days from today until the last chapter at this pace (0 is today); null with no goal or when finished. */
  daysLeft: number | null;
};

export function startRun(now: number, perDay: number): PlanRun {
  return { startedAt: now, perDay, done: [], day: null, dayCount: 0 };
}

/** What is left of a run once the reader stops following the plan. */
export function stopRun(run: PlanRun): PlanRun {
  return { startedAt: run.startedAt, perDay: 0, done: [], day: null, dayCount: 0, removed: true };
}

/** Ids of the plans the reader follows, the one started first coming first. */
export function followed(plans: Plans): string[] {
  return Object.keys(plans)
    .filter((id) => !plans[id].removed)
    .sort((a, b) => plans[a].startedAt - plans[b].startedAt);
}

/** The run after `chapterId` is read on `today`. Returns the same run when that changes nothing. */
export function markRead(run: PlanRun, chapters: readonly string[], chapterId: string, today: string): PlanRun {
  if (run.removed || !chapters.includes(chapterId) || run.done.includes(chapterId)) return run;
  return { ...run, done: [...run.done, chapterId], day: today, dayCount: (run.day === today ? run.dayCount : 0) + 1 };
}

/** Marks the chapter in every followed plan that has it. Returns the same object when none does. */
export function markReadEverywhere(
  plans: Plans,
  chaptersOf: (planId: string) => readonly string[] | undefined,
  chapterId: string,
  today: string,
): Plans {
  let next = plans;
  for (const id of Object.keys(plans)) {
    const chapters = chaptersOf(id);
    if (!chapters) continue;
    const run = markRead(plans[id], chapters, chapterId, today);
    if (run !== plans[id]) next = { ...next, [id]: run };
  }
  return next;
}

/** The first `limit` chapters of the plan not read yet, in the plan's order. */
export function unread(run: PlanRun, chapters: readonly string[], limit: number): string[] {
  const done = new Set(run.done);
  const out: string[] = [];
  for (const id of chapters) {
    if (out.length >= limit) break;
    if (!done.has(id)) out.push(id);
  }
  return out;
}

/**
 * Where the reader stands. A goal never falls behind: a day missed is not a debt, it only moves
 * the day the plan ends.
 */
export function planStatus(run: PlanRun, chapters: readonly string[], today: string): PlanStatus {
  const done = new Set(run.done);
  const total = chapters.length;
  const read = chapters.reduce((count, id) => count + (done.has(id) ? 1 : 0), 0);
  const left = total - read;
  const readToday = run.day === today ? run.dayCount : 0;
  const dueToday = run.perDay > 0 ? Math.min(left, Math.max(0, run.perDay - readToday)) : 0;
  const daysLeft = run.perDay > 0 && left > 0 ? Math.ceil((left - dueToday) / run.perDay) : null;
  return { total, read, left, finished: left === 0, readToday, dueToday, daysLeft };
}
