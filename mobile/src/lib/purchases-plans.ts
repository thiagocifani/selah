// The plans on sale and the arithmetic about them. Pure (no runtime imports), so
// scripts/account.test.ts can run it and every seller (demo, Stripe, the stores) can share it.

export type PlanId = 'monthly' | 'annual';

/** One way to subscribe, as the seller describes it. */
export type Plan = {
  id: PlanId;
  /** The price of one period (a month, or a year), formatted by the seller in the buyer's currency. */
  price: string;
  /** Whether it starts with the free trial for this buyer. */
  trial: boolean;
  /** Yearly plan only: what a month works out to, and how much cheaper than paying monthly (percent). */
  perMonth?: string;
  saving?: number;
};

/** Everything on sale, cheapest per month first when there is a yearly plan. */
export type Offer = Plan[];

/** Prices to show where nothing is really sold (see PRICE in src/i18n). */
export type DemoPrices = { monthly: string; annual: string; annualPerMonth: string };

/** How much cheaper a year is than twelve months, as a whole percent; undefined when it is not cheaper. */
export function yearlySaving(monthly: number, annual: number): number | undefined {
  if (!(monthly > 0) || !(annual > 0)) return undefined;
  const saving = Math.round((1 - annual / (monthly * 12)) * 100);
  return saving > 0 ? saving : undefined;
}

export function demoOffer(demo: DemoPrices): Offer {
  return [
    { id: 'annual', price: demo.annual, trial: true, perMonth: demo.annualPerMonth, saving: 20 },
    { id: 'monthly', price: demo.monthly, trial: true },
  ];
}
