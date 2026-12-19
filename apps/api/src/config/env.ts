import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["error", "warn", "log", "debug", "verbose"]).default("log"),
  API_PORT: z.coerce.number().int().default(3000),
  /**
   * Proxies in front of the API that append to X-Forwarded-For. Rate limits key on the client
   * IP, so this must match the deployment: 0 locally, 2 behind GKE's load balancer (it appends
   * the client and its own address). Too high lets a client spoof its IP.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:5173")
    .transform((s) =>
      s
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  TEMPORAL_ADDRESS: z.string().default("localhost:7233"),
  TEMPORAL_NAMESPACE: z.string().default("default"),
  TEMPORAL_TASK_QUEUE: z.string().default("frontrunner-main"),
  TEMPORAL_API_KEY: optionalString,
  /** Bearer token for /api/v1/admin. At least 32 characters; admin routes are off when unset. */
  ADMIN_TOKEN: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  ANTHROPIC_API_KEY: optionalString,
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  ANTHROPIC_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  GOOGLE_MAPS_API_KEY: optionalString,

  /** Public origin of the web app; sign-in and Stripe redirect back here. */
  APP_URL: z.string().url().default("http://localhost:5173"),

  // WorkOS AuthKit. Sign-in is off (routes return 503) until all three are set.
  WORKOS_API_KEY: optionalString,
  WORKOS_CLIENT_ID: optionalString,
  /** Encrypts the session cookie. At least 32 characters; `openssl rand -base64 32`. */
  WORKOS_COOKIE_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  /** Defaults to `${APP_URL}/api/v1/auth/callback`. Must be listed in the WorkOS dashboard. */
  WORKOS_REDIRECT_URI: z.preprocess(emptyToUndefined, z.string().url().optional()),

  // Stripe. Billing is off (routes return 503) until the key and the Starter and Pro prices are set.
  STRIPE_SECRET_KEY: optionalString,
  STRIPE_WEBHOOK_SECRET: optionalString,
  /** Monthly Price IDs (price_...) for the self-serve plans. */
  STRIPE_PRICE_STARTER: optionalString,
  STRIPE_PRICE_PRO: optionalString,
  /** Scale is sold by a person; subscriptions on this price (or prices) map to Scale. Comma-separated. */
  STRIPE_PRICE_SCALE: optionalString,
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment:\n${issues}`);
  }
  return parsed.data;
}
