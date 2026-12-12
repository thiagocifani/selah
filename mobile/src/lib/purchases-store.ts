// Real purchases, through RevenueCat (react-native-purchases) on top of the App Store and
// Google Play. Used when the build carries a RevenueCat public SDK key:
//
//   EXPO_PUBLIC_REVENUECAT_IOS_KEY       appl_…
//   EXPO_PUBLIC_REVENUECAT_ANDROID_KEY   goog_…
//   EXPO_PUBLIC_REVENUECAT_ENTITLEMENT   entitlement identifier, "plus" unless set
//
// react-native-purchases is pinned to version 11: version 12 installs on iPhone through Swift
// Package Manager only, which the rest of this app's native modules (CocoaPods) do not use yet.
//
// In RevenueCat: one entitlement, attached to a monthly subscription product (with a 7-day free
// introductory offer) in the current offering. Expo Go has no native store module, so it stays
// on the demo.

import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import RevenueCat, { type CustomerInfo, PURCHASES_ERROR_CODE, type PurchasesPackage } from 'react-native-purchases';

import type { Entitlement } from './entitlement';
import type { Offer, Purchases } from './purchases';
import { entitlementFromStore } from './store-entitlement';

const API_KEY = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
});
const ENTITLEMENT = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT || 'plus';
const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let buyer: (() => Promise<string>) | null = null;
let configuredFor: string | null = null;
let starting: Promise<void> | null = null;

/** Configures the SDK once, and tells it when the account on this phone changes (sign in, sign out). */
async function identify(): Promise<void> {
  if (!buyer) throw new Error('purchases: no buyer');
  const id = await buyer();
  if (configuredFor === id) return;
  if (configuredFor === null) RevenueCat.configure({ apiKey: API_KEY!, appUserID: id });
  else await RevenueCat.logIn(id);
  configuredFor = id;
}

function ready(): Promise<void> {
  const attempt = (starting ?? Promise.resolve()).catch(() => {}).then(identify);
  starting = attempt;
  return attempt;
}

/** The monthly package of the current offering, or the first one it has. */
async function monthlyPackage(): Promise<PurchasesPackage | null> {
  const offering = (await RevenueCat.getOfferings()).current;
  return offering?.monthly ?? offering?.availablePackages[0] ?? null;
}

function read(current: Entitlement, customer: CustomerInfo): Entitlement {
  return entitlementFromStore(current, customer.entitlements.all[ENTITLEMENT] ?? null, Date.now());
}

function cancelled(error: unknown): boolean {
  const e = error as { code?: string; userCancelled?: boolean | null } | null;
  return e?.userCancelled === true || e?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR;
}

async function buy(current: Entitlement): Promise<Entitlement> {
  await ready();
  const pack = await monthlyPackage();
  if (!pack) throw new Error('purchases: nothing on sale');
  try {
    const { customerInfo } = await RevenueCat.purchasePackage(pack);
    return read(current, customerInfo);
  } catch (error) {
    if (cancelled(error)) return current;
    throw error;
  }
}

const revenueCat: Purchases = {
  isDemo: false,
  setBuyer(publicId) {
    buyer = publicId;
  },
  async offer(): Promise<Offer | null> {
    try {
      await ready();
      const product = (await monthlyPackage())?.product;
      if (!product) return null;
      // Google Play describes the trial as a free phase of the plan; the App Store as an introductory price of 0.
      const plan = product.defaultOption;
      return {
        price: plan?.fullPricePhase?.price.formatted ?? product.priceString,
        trial: plan ? plan.freePhase !== null : product.introPrice?.price === 0,
      };
    } catch {
      return null;
    }
  },
  startTrial: buy,
  subscribe: buy,
  async restore(current) {
    await ready();
    return read(current, await RevenueCat.restorePurchases());
  },
  async refresh(current) {
    try {
      await ready();
      return read(current, await RevenueCat.getCustomerInfo());
    } catch {
      return current;
    }
  },
};

export const storePurchases: Purchases | null = API_KEY && !IN_EXPO_GO ? revenueCat : null;
