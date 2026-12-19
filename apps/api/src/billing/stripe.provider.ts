import type { Provider } from "@nestjs/common";
import Stripe from "stripe";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";

export const STRIPE = Symbol("STRIPE");

/** Null until STRIPE_SECRET_KEY is set. The SDK pins the API version it was built for. */
export const stripeProvider: Provider = {
  provide: STRIPE,
  inject: [ENV],
  useFactory: (env: Env): Stripe | null =>
    env.STRIPE_SECRET_KEY
      ? new Stripe(env.STRIPE_SECRET_KEY, {
          appInfo: { name: "Frontrunner" },
          maxNetworkRetries: 2,
        })
      : null,
};
