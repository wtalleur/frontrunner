import { RequestMethod, type INestApplication } from "@nestjs/common";
import helmet from "helmet";
import type { Env } from "./config/env";

/** Shared by main.ts and the e2e tests so both run the same HTTP pipeline. */
export function configureApp(app: INestApplication, env: Env) {
  app.use(helmet());
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  // Everything lives under /api except the probes Kubernetes calls directly.
  app.setGlobalPrefix("api", {
    exclude: [
      { path: "healthz", method: RequestMethod.GET },
      { path: "readyz", method: RequestMethod.GET },
    ],
  });
  app.enableShutdownHooks();
}
