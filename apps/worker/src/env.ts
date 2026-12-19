import { z } from "zod";

const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  TEMPORAL_ADDRESS: z.string().default("localhost:7233"),
  TEMPORAL_NAMESPACE: z.string().default("default"),
  TEMPORAL_TASK_QUEUE: z.string().default("frontrunner-main"),
  TEMPORAL_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  NWS_USER_AGENT: z.string().default("Frontrunner (ops@getfrontrunner.ai)"),
  /** Optional Socrata app token (USAC and city open-data portals); without one requests are throttled. */
  SOCRATA_APP_TOKEN: z.preprocess(emptyToUndefined, z.string().optional()),
  /** Register Temporal schedules for every implemented source at startup. */
  ENSURE_SCHEDULES: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export type WorkerEnv = z.infer<typeof schema>;
export const loadEnv = (): WorkerEnv => schema.parse(process.env);
