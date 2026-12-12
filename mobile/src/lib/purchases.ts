// Purchases adapter. The app only talks to this interface.
//
// On a phone built with a RevenueCat key, purchases go through the App Store or Google Play
// (src/lib/purchases-store.ts). The web app sells through Stripe when the server has it set up
// (src/lib/purchases-store.web.ts). Everywhere else (Expo Go, a build with no key, a server
// with no Stripe) the `demoPurchases` below simulate the store locally so the 7-day trial
// flow can still be exercised. No money moves in the demo.

import { type Entitlement, extendSubscription, startTrial } from './entitlement';
import { storePurchases } from './purchases-store';

/** What the store is selling: the monthly price as the store formats it, and whether it starts with a free trial. */
export type Offer = { price: string; trial: boolean };

export interface Purchases {
  readonly isDemo: boolean;
  /**
   * Says how to find out who is buying: the account's public id. The backend webhook
   * (POST /webhooks/revenuecat) matches purchases to accounts by it.
   */
  setBuyer(publicId: () => Promise<string>): void;
  /** The subscription on sale, or null when the store cannot be reached. */
  offer(fallbackPrice: string): Promise<Offer | null>;
  /** Starts the subscription with its free trial. Resolves to `current` when the buyer cancels; throws when the store fails. */
  startTrial(current: Entitlement): Promise<Entitlement>;
  /** Starts the subscription. Resolves to `current` when the buyer cancels; throws when the store fails. */
  subscribe(current: Entitlement): Promise<Entitlement>;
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
  async offer(fallbackPrice) {
    return { price: fallbackPrice, trial: true };
  },
  async startTrial(current) {
    return startTrial(current, Date.now());
  },
  async subscribe(current) {
    return extendSubscription(current, Date.now(), 30);
  },
  async restore(current) {
    return current;
  },
  async refresh(current) {
    return current;
  },
};

export const purchases: Purchases = storePurchases ?? demoPurchases;
