// Gamification rules. Pure functions only, so they can be tested without React.

export type Progress = {
  xp: number;
  versesRead: number;
  currentStreak: number;
  longestStreak: number;
  /** Local calendar day (YYYY-MM-DD) of the last verse read. */
  lastReadOn: string | null;
  /** Verses read per local calendar day. */
  days: Record<string, number>;
  /** Verse ids already rewarded today; a verse earns XP once per day. */
  readToday: string[];
  streakFreezes: number;
  goalsMet: number;
};

export type ReadEvents = {
  counted: boolean;
  xpGained: number;
  firstOfDay: boolean;
  goalReached: boolean;
  usedFreeze: boolean;
  earnedFreeze: boolean;
  leveledUp: boolean;
  /** Streak after this read. */
  streak: number;
};

export const XP_PER_VERSE = 10;
export const XP_GOAL_BONUS = 50;
export const MAX_FREEZES = 2;
export const FREEZE_EVERY_DAYS = 7;
export const GOAL_OPTIONS = [3, 5, 10, 20] as const;

export const initialProgress: Progress = {
  xp: 0,
  versesRead: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastReadOn: null,
  days: {},
  readToday: [],
  streakFreezes: 1,
  goalsMet: 0,
};

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(day: string, amount: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + amount));
}

/** Whole calendar days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/**
 * The streak to show today. A streak survives yesterday being the last read
 * day, and survives one fully missed day if a freeze is available.
 */
export function effectiveStreak(p: Progress, today: string): number {
  if (!p.lastReadOn) return 0;
  const gap = daysBetween(p.lastReadOn, today);
  if (gap <= 1) return p.currentStreak;
  if (gap === 2 && p.streakFreezes > 0) return p.currentStreak;
  return 0;
}

export function readOn(p: Progress, day: string): number {
  return p.days[day] ?? 0;
}

export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 50)) + 1;
}

export function xpForLevel(level: number): number {
  return 50 * (level - 1) ** 2;
}

/** 0..1 progress through the current level. */
export function levelProgress(xp: number): number {
  const level = levelForXp(xp);
  const start = xpForLevel(level);
  const end = xpForLevel(level + 1);
  return (xp - start) / (end - start);
}

/** Index into the six level titles (Seeker … Shepherd). */
export function titleIndex(level: number): number {
  return Math.min(5, Math.floor((level - 1) / 3));
}

export function recordRead(
  p: Progress,
  verseId: string,
  today: string,
  dailyGoal: number,
): { progress: Progress; events: ReadEvents } {
  const sameDay = p.lastReadOn === today;
  const readToday = sameDay ? p.readToday : [];
  const none: ReadEvents = {
    counted: false,
    xpGained: 0,
    firstOfDay: false,
    goalReached: false,
    usedFreeze: false,
    earnedFreeze: false,
    leveledUp: false,
    streak: p.currentStreak,
  };
  if (readToday.includes(verseId)) return { progress: p, events: none };

  let { currentStreak, streakFreezes } = p;
  let usedFreeze = false;
  let earnedFreeze = false;

  if (!sameDay) {
    const gap = p.lastReadOn ? daysBetween(p.lastReadOn, today) : Infinity;
    if (gap === 1) {
      currentStreak += 1;
    } else if (gap === 2 && streakFreezes > 0) {
      streakFreezes -= 1;
      usedFreeze = true;
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }
    if (currentStreak % FREEZE_EVERY_DAYS === 0 && streakFreezes < MAX_FREEZES) {
      streakFreezes += 1;
      earnedFreeze = true;
    }
  }

  const before = readOn(p, today);
  const after = before + 1;
  const goalReached = before < dailyGoal && after >= dailyGoal;
  const xpGained = XP_PER_VERSE + (goalReached ? XP_GOAL_BONUS : 0);
  const xp = p.xp + xpGained;

  const progress: Progress = {
    xp,
    versesRead: p.versesRead + 1,
    currentStreak,
    longestStreak: Math.max(p.longestStreak, currentStreak),
    lastReadOn: today,
    days: { ...p.days, [today]: after },
    readToday: [...readToday, verseId],
    streakFreezes,
    goalsMet: p.goalsMet + (goalReached ? 1 : 0),
  };

  return {
    progress,
    events: {
      counted: true,
      xpGained,
      firstOfDay: !sameDay,
      goalReached,
      usedFreeze,
      earnedFreeze,
      leveledUp: levelForXp(xp) > levelForXp(p.xp),
      streak: currentStreak,
    },
  };
}

export type AchievementId =
  | 'first_verse'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30'
  | 'verses_50'
  | 'verses_250'
  | 'goals_7';

/** Each achievement counts one thing up to a target; it is earned when the count gets there. */
export const ACHIEVEMENTS: {
  id: AchievementId;
  target: number;
  count: (p: Progress) => number;
  earned: (p: Progress) => boolean;
}[] = (
  [
    { id: 'first_verse', target: 1, count: (p: Progress) => p.versesRead },
    { id: 'streak_3', target: 3, count: (p: Progress) => p.longestStreak },
    { id: 'streak_7', target: 7, count: (p: Progress) => p.longestStreak },
    { id: 'streak_30', target: 30, count: (p: Progress) => p.longestStreak },
    { id: 'verses_50', target: 50, count: (p: Progress) => p.versesRead },
    { id: 'verses_250', target: 250, count: (p: Progress) => p.versesRead },
    { id: 'goals_7', target: 7, count: (p: Progress) => p.goalsMet },
  ] as const
).map((a) => ({ ...a, earned: (p: Progress) => a.count(p) >= a.target }));

/** Deterministic daily shuffle so the feed changes each day but is stable within it. */
export function dailyOrder<T>(items: readonly T[], day: string): T[] {
  let seed = 0;
  for (let i = 0; i < day.length; i++) seed = (seed * 31 + day.charCodeAt(i)) >>> 0;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---- When to remind the reader to come back ----

/** Reminders go out in the evening, while there is still time to read. */
export const REMINDER_HOUR = 20;
const DAYS_AHEAD = 7;

export type Reminder = {
  /** When to show it (ms since epoch). */
  at: number;
  /** The streak that would be lost by not reading that day; 0 when there is none to lose. */
  streak: number;
  /** True when the reader's plan has chapters to read that day. */
  plan: boolean;
};

/**
 * One reminder per evening for the coming week, skipping today when the evening has passed or
 * there is nothing left to say: the reader has read, and the plan they follow asks no more of
 * today. Opening the app plans the week again, so someone who stops opening it stops hearing
 * from it after seven days.
 *
 * `plan` is how the reader's plan with a daily goal stands today: 'due' while chapters are left
 * to read, 'met' once they are read, 'none' when no plan with a goal is being followed.
 */
export function planReminders(progress: Progress, now: Date, plan: 'none' | 'due' | 'met' = 'none'): Reminder[] {
  const reminders: Reminder[] = [];
  const today = dayKey(now);
  for (let offset = 0; offset < DAYS_AHEAD; offset += 1) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, REMINDER_HOUR, 0, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    const day = dayKey(at);
    const read = progress.lastReadOn === day;
    const due = day === today ? plan === 'due' : plan !== 'none';
    if (read && !due) continue;
    reminders.push({ at: at.getTime(), streak: read ? 0 : effectiveStreak(progress, day), plan: due });
  }
  return reminders;
}
