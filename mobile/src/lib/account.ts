// What moves between this phone and the account on the server. Pure functions and types only
// (no runtime imports), so scripts/account.test.ts can run them without React.

import type { Entitlement } from './entitlement';
import type { Progress } from './game';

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
  entitlement: { premium_until: string | null; trial_started_at: string | null };
};

/** The part of the app's state that belongs to the account. */
export type Syncable = {
  dailyGoal: number;
  progress: Progress;
  saved: string[];
  chapters: string[];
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
    displayName: account.device.display_name,
    username: account.device.username,
    email: account.device.email,
    emailVerified: account.device.email_verified ?? false,
    entitlement,
  };
}
