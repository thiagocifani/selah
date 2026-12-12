// What moves between this phone and the account on the server. Pure functions and types only
// (no runtime imports), so scripts/account.test.ts can run them without React.

import type { Entitlement } from './entitlement';
import type { Progress } from './game';
import type { PlanRun, Plans } from './plans';

/** A reading plan run as the server keeps it. */
export type WirePlan = {
  started_at: number;
  per_day?: number;
  done?: string[];
  day?: string | null;
  day_count?: number;
  removed?: boolean;
};

function toWirePlan(run: PlanRun): WirePlan {
  if (run.removed) return { started_at: run.startedAt, removed: true };
  return { started_at: run.startedAt, per_day: run.perDay, done: run.done, day: run.day, day_count: run.dayCount };
}

function fromWirePlan(plan: WirePlan): PlanRun {
  const run: PlanRun = {
    startedAt: plan.started_at,
    perDay: plan.per_day ?? 0,
    done: plan.done ?? [],
    day: plan.day ?? null,
    dayCount: plan.day_count ?? 0,
  };
  return plan.removed ? { ...run, removed: true } : run;
}

const mapValues = <A, B>(map: Record<string, A>, each: (value: A) => B): Record<string, B> =>
  Object.fromEntries(Object.entries(map).map(([key, value]) => [key, each(value)]));

/** The account as the server describes it (GET /me, PUT /sync, POST /session). */
export type AccountSnapshot = {
  device: { display_name: string | null; username: string | null; email: string | null; email_verified?: boolean };
  progress: {
    xp: number;
    verses_read: number;
    current_streak: number;
    longest_streak: number;
    last_read_on: string | null;
    daily_goal: number;
    streak_freezes: number;
    goals_met: number;
    days: Record<string, number>;
  };
  saved: string[];
  chapters: string[];
  /** The reader's own notes, by verse id. Missing from a server that does not keep them yet. */
  notes?: Record<string, string>;
  /** Reading plans, by plan id. Missing from a server that does not keep them yet. */
  plans?: Record<string, WirePlan>;
  entitlement: { premium_until: string | null; trial_started_at: string | null };
};

/** The part of the app's state that belongs to the account. */
export type Syncable = {
  dailyGoal: number;
  progress: Progress;
  saved: string[];
  chapters: string[];
  /** The reader's own notes, by verse id. */
  notes: Record<string, string>;
  /** Verses whose note changed here and has not reached the account yet. */
  noteEdits: string[];
  /** Reading plans the reader follows or stopped following, by plan id. */
  plans: Plans;
  displayName: string | null;
  username: string | null;
  email: string | null;
  /** False until the reader opens the link sent to their address. */
  emailVerified: boolean;
  entitlement: Entitlement;
};

export type SyncPayload = {
  progress: Partial<AccountSnapshot['progress']>;
  saved: string[];
  chapters: string[];
  /** Only the notes that changed on this phone; an empty text deletes the note. */
  notes: Record<string, string>;
  /** Every plan this phone knows; the server joins each with what the account has. */
  plans: Record<string, WirePlan>;
  trial_started_at: string | null;
  merge?: boolean;
};

/** What this phone sends. `joining` marks the first sync after signing in to an existing account. */
export function toSyncPayload(state: Syncable, joining = false): SyncPayload {
  const p = state.progress;
  return {
    progress: {
      xp: p.xp,
      verses_read: p.versesRead,
      current_streak: p.currentStreak,
      longest_streak: p.longestStreak,
      ...(p.lastReadOn ? { last_read_on: p.lastReadOn } : {}),
      daily_goal: state.dailyGoal,
      streak_freezes: p.streakFreezes,
      goals_met: p.goalsMet,
      days: p.days,
    },
    saved: state.saved,
    chapters: state.chapters,
    // A phone joining an account brings every note it holds, and the server keeps both sides.
    notes: joining ? state.notes : Object.fromEntries(state.noteEdits.map((id) => [id, state.notes[id] ?? ''])),
    plans: mapValues(state.plans, toWirePlan),
    trial_started_at: state.entitlement.trialStartedAt,
    ...(joining ? { merge: true } : {}),
  };
}

/**
 * The state after taking the server's answer. The server has already merged what this phone
 * sent, so its numbers win. `readToday` (verses already rewarded today) stays local, and is
 * emptied when the account's last reading day is not the one this phone knew.
 */
export function adoptAccount<S extends Syncable>(state: S, account: AccountSnapshot, entitlement: Entitlement): S {
  const p = account.progress;
  return {
    ...state,
    dailyGoal: p.daily_goal,
    progress: {
      ...state.progress,
      xp: p.xp,
      versesRead: p.verses_read,
      currentStreak: p.current_streak,
      longestStreak: p.longest_streak,
      lastReadOn: p.last_read_on,
      days: p.days,
      streakFreezes: p.streak_freezes,
      goalsMet: p.goals_met,
      readToday: p.last_read_on === state.progress.lastReadOn ? state.progress.readToday : [],
    },
    saved: account.saved,
    chapters: account.chapters,
    // A server that does not keep notes yet says nothing about them: they stay here, still to be sent.
    notes: account.notes ?? state.notes,
    noteEdits: account.notes ? [] : state.noteEdits,
    plans: account.plans ? mapValues(account.plans, fromWirePlan) : state.plans,
    displayName: account.device.display_name,
    username: account.device.username,
    email: account.device.email,
    emailVerified: account.device.email_verified ?? false,
    entitlement,
  };
}
