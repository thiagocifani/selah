// Purchases in the web app. When the server sells the subscription through Stripe, buying
// means leaving for Stripe's payment page and coming back to the paywall; the server hears
// from Stripe (a webhook) and is the one that knows who has access. When the server sells
// nothing, this behaves like the demo: a free trial, started here and claimed on the server.

import * as api from './api';
import { type Entitlement, extendSubscription, startTrial } from './entitlement';
import type { Purchases } from './purchases';
import { demoOffer, type Offer, type Plan, type PlanId, yearlySaving } from './purchases-plans';

let buyer: (() => Promise<string>) | null = null;
/** What the server last said about billing; null until it has been asked. */
let billing: api.Billing | null = null;

// The account exists before any of these calls (the buyer lookup creates it in the reader's
// language), so the language passed on from here is never used.
const LOCALE = 'en';

async function ask(): Promise<api.Billing | null> {
  try {
    await buyer?.();
    billing = await api.fetchBilling(LOCALE);
  } catch {
    // Offline: keep what was known.
  }
  return billing;
}

function priceLabel(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(navigator.language, { style: 'currency', currency: currency.toUpperCase() }).format(amount / 100);
  } catch {
    return `${(amount / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

/** Under Stripe the server decides: its dates replace the ones kept here, so a cancellation shows up too. */
async function fromServer(current: Entitlement): Promise<Entitlement> {
  const { entitlement } = await api.fetchAccount(LOCALE);
  const next = {
    trialStartedAt: entitlement.trial_started_at ?? current.trialStartedAt,
    premiumUntil: entitlement.premium_until,
  };
  return next.trialStartedAt === current.trialStartedAt && next.premiumUntil === current.premiumUntil ? current : next;
}

/** Leaves for Stripe's payment page. The promise never settles: the page is going away. */
async function checkout(current: Entitlement, plan: PlanId): Promise<Entitlement> {
  const url = await api.startCheckout(plan, LOCALE);
  if (url === null) return fromServer(current);
  window.location.assign(url);
  return new Promise<Entitlement>(() => {});
}

const web: Purchases = {
  get isDemo() {
    return billing?.enabled !== true;
  },
  setBuyer(publicId) {
    buyer = publicId;
  },
  async offer(demo): Promise<Offer | null> {
    const known = await ask();
    const monthly = known?.enabled ? known.plans.find((plan) => plan.id === 'monthly') : undefined;
    if (!known || !monthly) {
      return demoOffer(demo);
    }
    const trial = known.trial_available;
    const plans: Plan[] = [{ id: 'monthly', price: priceLabel(monthly.amount, monthly.currency), trial }];
    const annual = known.plans.find((plan) => plan.id === 'annual');
    if (annual) {
      plans.unshift({
        id: 'annual',
        price: priceLabel(annual.amount, annual.currency),
        trial,
        perMonth: priceLabel(Math.round(annual.amount / 12), annual.currency),
        saving: yearlySaving(monthly.amount, annual.amount),
      });
    }
    return plans;
  },
  async startTrial(current, plan) {
    return (await ask())?.enabled ? checkout(current, plan) : startTrial(current, Date.now());
  },
  async subscribe(current, plan) {
    return (await ask())?.enabled ? checkout(current, plan) : extendSubscription(current, Date.now(), plan === 'annual' ? 365 : 30);
  },
  async restore(current) {
    return (await ask())?.enabled ? fromServer(current) : current;
  },
  async refresh(current) {
    try {
      return (await ask())?.enabled ? await fromServer(current) : current;
    } catch {
      return current;
    }
  },
  async manage() {
    if (!(await ask())?.manageable) return false;
    window.location.assign(await api.billingPortal(LOCALE));
    return true;
  },
};

export const storePurchases: Purchases | null = api.apiConfigured ? web : null;
