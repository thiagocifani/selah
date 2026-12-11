// Purchases adapter. The app only talks to this interface.
//
// `demoPurchases` simulates the store locally so the 7-day trial flow can be
// exercised in Expo Go, the simulator and on web. No money moves.
//
// For release, implement the same interface with RevenueCat
// (react-native-purchases): one monthly subscription product configured in
// App Store Connect / Google Play with a 7-day free introductory offer, and
// `Purchases.logIn(device.public_id)` so the backend webhook
// (POST /webhooks/revenuecat) can match the purchase to the device.

import { type Entitlement, extendSubscription, startTrial } from './entitlement';

export interface Purchases {
  readonly isDemo: boolean;
  startTrial(current: Entitlement): Promise<Entitlement>;
  subscribe(current: Entitlement): Promise<Entitlement>;
  restore(current: Entitlement): Promise<Entitlement>;
}

export const demoPurchases: Purchases = {
  isDemo: true,
  async startTrial(current) {
    return startTrial(current, Date.now());
  },
  async subscribe(current) {
    return extendSubscription(current, Date.now(), 30);
  },
  async restore(current) {
    return current;
  },
};

export const purchases: Purchases = demoPurchases;
