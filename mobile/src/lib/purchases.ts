// Purchases adapter. The app only talks to this interface.
//
// On a phone built with a RevenueCat key, purchases go through the App Store or Google Play
// (src/lib/purchases-store.ts). The web app sells through Stripe when the server has it set up
// (src/lib/purchases-store.web.ts). Everywhere else (Expo Go, a build with no key, a server
// with no Stripe) the `demoPurchases` below simulate the store locally so the 7-day trial
// flow can still be exercised. No money moves in the demo.

import { type Entitlement, extendSubscription, startTrial } from './entitlement';
import { type DemoPrices, demoOffer, type Offer, type PlanId } from './purchases-plans';
import { storePurchases } from './purchases-store';

export type { DemoPrices, Offer, Plan, PlanId } from './purchases-plans';

export interface Purchases {
  readonly isDemo: boolean;
  /**
   * Says how to find out who is buying: the account's public id. The backend webhook
   * (POST /webhooks/revenuecat) matches purchases to accounts by it.
   */
  setBuyer(publicId: () => Promise<string>): void;
  /** The plans on sale, or null when the store cannot be reached. */
  offer(demo: DemoPrices): Promise<Offer | null>;
  /** Starts the chosen plan with its free trial. Resolves to `current` when the buyer cancels; throws when the store fails. */
  startTrial(current: Entitlement, plan: PlanId): Promise<Entitlement>;
  /** Starts the chosen plan. Resolves to `current` when the buyer cancels; throws when the store fails. */
  subscribe(current: Entitlement, plan: PlanId): Promise<Entitlement>;
  /** Brings back purchases made with the same store account. */
  restore(current: Entitlement): Promise<Entitlement>;
  /** What the store knows right now; called when the app opens. Never throws. */
  refresh(current: Entitlement): Promise<Entitlement>;
  /**
   * Opens the seller's own page for changing the payment method or cancelling, where there is
   * one (the web app, through Stripe). Resolves false when this buyer has nothing to manage.
   */
  manage?(): Promise<boolean>;
}

export const demoPurchases: Purchases = {
  isDemo: true,
  setBuyer() {},
  async offer(demo) {
    return demoOffer(demo);
  },
  async startTrial(current) {
    return startTrial(current, Date.now());
  },
  async subscribe(current, plan) {
    return extendSubscription(current, Date.now(), plan === 'annual' ? 365 : 30);
  },
  async restore(current) {
    return current;
  },
  async refresh(current) {
    return current;
  },
};

export const purchases: Purchases = storePurchases ?? demoPurchases;
