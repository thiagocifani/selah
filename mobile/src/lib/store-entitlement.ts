// Turns what the store says about the subscription into the app's own Entitlement.
// Pure (no runtime imports), so scripts/account.test.ts can run it without React.

import type { Entitlement } from './entitlement';

/** The fields of RevenueCat's entitlement info that matter here. */
export type StoreEntitlement = {
  isActive: boolean;
  periodType: string;
  originalPurchaseDate: string;
  /** Null for access that never expires. */
  expirationDate: string | null;
};

const FOREVER_MS = 100 * 365 * 86_400_000;

/**
 * `info` is null when this buyer never had the subscription: nothing changes. Otherwise the
 * store decides until when access runs, including taking it back after a refund. Any
 * purchase also means the free trial is spent, since the store grants it once.
 */
export function entitlementFromStore(current: Entitlement, info: StoreEntitlement | null, now: number): Entitlement {
  if (!info) return current;
  const until = info.expirationDate
    ? Date.parse(info.expirationDate)
    : info.isActive
      ? now + FOREVER_MS
      : now;
  const next = {
    trialStartedAt: current.trialStartedAt ?? new Date(Date.parse(info.originalPurchaseDate)).toISOString(),
    premiumUntil: new Date(info.isActive ? until : Math.min(until, now)).toISOString(),
  };
  return next.trialStartedAt === current.trialStartedAt && next.premiumUntil === current.premiumUntil ? current : next;
}
