/**
 * Packaging: what each plan costs and what it unlocks. Prices here are what the app shows;
 * what customers are charged comes from the Stripe Price each plan maps to
 * (`STRIPE_PRICE_PRO`, `STRIPE_PRICE_TEAM`). Keep the two in step.
 */
export const PLAN_KEYS = ["free", "pro", "team"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

/** Plans a customer can buy through Stripe Checkout. */
export const PAID_PLAN_KEYS = ["pro", "team"] as const satisfies readonly PlanKey[];
export type PaidPlanKey = (typeof PAID_PLAN_KEYS)[number];

export interface PlanLimits {
  /** Households shown per play run. */
  rowsPerPlay: number;
  /** Saved plays per workspace; null means unlimited. */
  savedPlays: number | null;
  /** Members per workspace; null means unlimited (billed per seat). */
  seats: number | null;
  /** Household unlocks granted each month, per seat on per-seat plans. */
  monthlyCredits: number;
}

export interface PlanDefinition {
  key: PlanKey;
  name: string;
  tagline: string;
  /** Display price in whole US dollars per month (per seat when `perSeat`). */
  priceMonthlyUsd: number;
  perSeat: boolean;
  limits: PlanLimits;
  features: string[];
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  free: {
    key: "free",
    name: "Free",
    tagline: "Try signal-based prospecting in your market.",
    priceMonthlyUsd: 0,
    perSeat: false,
    limits: { rowsPerPlay: 25, savedPlays: 1, seats: 2, monthlyCredits: 10 },
    features: [
      "Up to 2 people",
      "Signal Explorer and template plays",
      "25 households per play",
      "10 unlocks a month",
    ],
  },
  pro: {
    key: "pro",
    name: "Pro",
    tagline: "For an owner-operator working their own territory.",
    priceMonthlyUsd: 99,
    perSeat: false,
    limits: { rowsPerPlay: 500, savedPlays: 25, seats: 3, monthlyCredits: 250 },
    features: [
      "Everything in Free",
      "Up to 3 people",
      "500 households per play",
      "25 saved plays with alerts",
      "250 unlocks a month",
      "AI outreach openers",
    ],
  },
  team: {
    key: "team",
    name: "Team",
    tagline: "For sales teams sharing territories and plays.",
    priceMonthlyUsd: 79,
    perSeat: true,
    limits: { rowsPerPlay: 2000, savedPlays: null, seats: null, monthlyCredits: 250 },
    features: [
      "Everything in Pro",
      "Unlimited seats, billed per seat",
      "Unlimited saved plays",
      "2,000 households per play",
      "Company domain auto-join without a seat cap",
    ],
  },
};

export function getPlan(key: PlanKey): PlanDefinition {
  return PLANS[key];
}

export function isPaidPlan(key: string): key is PaidPlanKey {
  return (PAID_PLAN_KEYS as readonly string[]).includes(key);
}

/** True when a workspace on `plan` with `used` seats taken can add `adding` more. */
export function hasSeatCapacity(plan: PlanKey, used: number, adding = 1): boolean {
  const limit = PLANS[plan].limits.seats;
  return limit === null || used + adding <= limit;
}

/**
 * Stripe subscription statuses that keep a paid plan's features on. `past_due` keeps access
 * while Stripe retries the card; anything else drops the workspace back to Free.
 */
export const ENTITLED_SUBSCRIPTION_STATUSES = ["active", "trialing", "past_due"] as const;

export function isEntitledStatus(status: string | null | undefined): boolean {
  return (ENTITLED_SUBSCRIPTION_STATUSES as readonly string[]).includes(status ?? "");
}
