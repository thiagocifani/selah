// Premium access: a 7-day free trial, then a paid subscription.
// Pure logic; the purchase itself goes through src/lib/purchases.ts.

export const TRIAL_DAYS = 7;
const DAY_MS = 86_400_000;

export type Entitlement = {
  /** ISO timestamp of when the free trial began; a trial can only start once. */
  trialStartedAt: string | null;
  /** ISO timestamp until which premium is active (trial or paid). */
  premiumUntil: string | null;
};

export type AccessStatus = 'none' | 'trial' | 'subscribed' | 'expired';

export const initialEntitlement: Entitlement = { trialStartedAt: null, premiumUntil: null };

export function trialEndsAt(e: Entitlement): number | null {
  return e.trialStartedAt ? Date.parse(e.trialStartedAt) + TRIAL_DAYS * DAY_MS : null;
}

export function accessStatus(e: Entitlement, now: number): AccessStatus {
  const active = e.premiumUntil !== null && Date.parse(e.premiumUntil) > now;
  if (active) {
    const trialEnd = trialEndsAt(e);
    return trialEnd !== null && now < trialEnd ? 'trial' : 'subscribed';
  }
  return e.trialStartedAt ? 'expired' : 'none';
}

export function isPremium(e: Entitlement, now: number): boolean {
  const s = accessStatus(e, now);
  return s === 'trial' || s === 'subscribed';
}

export function trialDaysLeft(e: Entitlement, now: number): number {
  const end = trialEndsAt(e);
  if (end === null || now >= end) return 0;
  return Math.ceil((end - now) / DAY_MS);
}

export function startTrial(e: Entitlement, now: number): Entitlement {
  if (e.trialStartedAt) return e;
  return {
    trialStartedAt: new Date(now).toISOString(),
    premiumUntil: new Date(now + TRIAL_DAYS * DAY_MS).toISOString(),
  };
}

export function extendSubscription(e: Entitlement, now: number, days: number): Entitlement {
  const base = Math.max(now, e.premiumUntil ? Date.parse(e.premiumUntil) : 0);
  return { ...e, premiumUntil: new Date(base + days * DAY_MS).toISOString() };
}

/**
 * This phone's access after hearing from the account. The trial belongs to the account, so the
 * earliest start wins and signing in on a new phone never begins a second trial. A paid period
 * (anything running past the trial) is kept, whichever side knows about it.
 */
export function withServerEntitlement(
  local: Entitlement,
  server: { trial_started_at: string | null; premium_until: string | null },
): Entitlement {
  const starts = [local.trialStartedAt, server.trial_started_at].filter((s): s is string => s !== null).map(Date.parse);
  const untils = [server.premium_until, local.premiumUntil].filter((s): s is string => s !== null).map(Date.parse);
  if (starts.length === 0) {
    return { trialStartedAt: null, premiumUntil: untils.length ? new Date(Math.max(...untils)).toISOString() : null };
  }
  const start = Math.min(...starts);
  // A local end date that is only the end of this phone's own (later) trial does not count as paid.
  const localTrialEnd = trialEndsAt(local);
  const paid = untils.filter((until) => localTrialEnd === null || until > localTrialEnd);
  return {
    trialStartedAt: new Date(start).toISOString(),
    premiumUntil: new Date(Math.max(start + TRIAL_DAYS * DAY_MS, ...paid)).toISOString(),
  };
}
