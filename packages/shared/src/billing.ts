/**
 * Packaging, from the business plan: price on areas (ZIPs) and credits, so one model fits a
 * solar installer, a lawn crew and an insurance agent. One credit unlocks one household's
 * contacts. Prices here are what the app shows; what customers are charged comes from the
 * Stripe Price each plan maps to (`STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO`,
 * `STRIPE_PRICE_SCALE`). Keep the two in step.
 */
export const PLAN_KEYS = ["free", "starter", "pro", "scale"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];

/** Plans a customer can buy themselves through Stripe Checkout. */
export const SELF_SERVE_PLAN_KEYS = ["starter", "pro"] as const satisfies readonly PlanKey[];
export type SelfServePlanKey = (typeof SELF_SERVE_PLAN_KEYS)[number];

/** Plans that bill through Stripe. Scale is sold by a person and set up in Stripe by hand. */
export const PAID_PLAN_KEYS = ["starter", "pro", "scale"] as const satisfies readonly PlanKey[];
export type PaidPlanKey = (typeof PAID_PLAN_KEYS)[number];

export interface PlanLimits {
  /** ZIP codes the workspace can watch; null means custom (agreed per contract). */
  zips: number | null;
  /** Household unlocks granted each month; null means custom. */
  monthlyCredits: number | null;
  /** Members per workspace; null means custom. */
  seats: number | null;
  /** Households shown per play run. */
  rowsPerPlay: number;
  /** False limits the workspace to template plays. */
  customPlays: boolean;
  /** How late event alerts arrive. Free sees them after 48 hours. */
  alertDelayHours: number;
}

export interface PlanDefinition {
  key: PlanKey;
  name: string;
  tagline: string;
  /** Display price in whole US dollars per month; for Scale, the starting price. */
  priceMonthlyUsd: number;
  /** "from $799/mo": priced per contract, bought through sales. */
  priceFrom: boolean;
  selfServe: boolean;
  limits: PlanLimits;
  features: string[];
}

export const PLANS: Record<PlanKey, PlanDefinition> = {
  free: {
    key: "free",
    name: "Free",
    tagline: "See the demand in your area.",
    priceMonthlyUsd: 0,
    priceFrom: false,
    selfServe: true,
    limits: {
      zips: 1,
      monthlyCredits: 10,
      seats: 1,
      rowsPerPlay: 25,
      customPlays: false,
      alertDelayHours: 48,
    },
    features: [
      "1 ZIP code",
      "10 credits a month",
      "Signal Explorer and template plays",
      "25 households per play",
      "Alerts 48 hours late",
    ],
  },
  starter: {
    key: "starter",
    name: "Starter",
    tagline: "For an owner-operator working their own territory.",
    priceMonthlyUsd: 99,
    priceFrom: false,
    selfServe: true,
    limits: {
      zips: 5,
      monthlyCredits: 300,
      seats: 2,
      rowsPerPlay: 250,
      customPlays: false,
      alertDelayHours: 0,
    },
    features: [
      "5 ZIP codes",
      "300 credits a month",
      "2 seats",
      "Template plays",
      "Real-time alerts",
      "CSV and CRM export",
      "DNC-scrubbed call lists",
    ],
  },
  pro: {
    key: "pro",
    name: "Pro",
    tagline: "For crews and sales teams covering a metro.",
    priceMonthlyUsd: 299,
    priceFrom: false,
    selfServe: true,
    limits: {
      zips: 25,
      monthlyCredits: 1200,
      seats: 5,
      rowsPerPlay: 1000,
      customPlays: true,
      alertDelayHours: 0,
    },
    features: [
      "25 ZIP codes",
      "1,200 credits a month",
      "5 seats",
      "Custom play builder",
      "Outreach automation",
      "Premium signals and scoring",
    ],
  },
  scale: {
    key: "scale",
    name: "Scale",
    tagline: "For multi-territory operators and partners.",
    priceMonthlyUsd: 799,
    priceFrom: true,
    selfServe: false,
    limits: {
      zips: null,
      monthlyCredits: null,
      seats: null,
      rowsPerPlay: 5000,
      customPlays: true,
      alertDelayHours: 0,
    },
    features: [
      "Custom areas, credits and seats",
      "Custom plays and API access",
      "Territory locks",
      "Custom data sources",
      "Rep support",
    ],
  },
};

/** Extra credits beyond the plan, per the business plan. Not sold in the app yet. */
export const EXTRA_CREDIT_PRICE_USD = 0.25;

export function getPlan(key: PlanKey): PlanDefinition {
  return PLANS[key];
}

export function isSelfServePlan(key: string): key is SelfServePlanKey {
  return (SELF_SERVE_PLAN_KEYS as readonly string[]).includes(key);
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
