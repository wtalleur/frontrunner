import { RequestMethod, type INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { SESSION_COOKIE } from "./auth/session.service";
import type { Env } from "./config/env";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Create the app with `{ rawBody: true }` (Stripe webhooks verify the raw bytes). Shared by
 * main.ts and the e2e tests so both run the same HTTP pipeline.
 */
export function configureApp(app: INestApplication, env: Env) {
  // req.ip is the real client only when we trust exactly the proxies we run behind.
  (app as NestExpressApplication).set("trust proxy", env.TRUST_PROXY_HOPS);
  app.use(helmet());
  app.use(cookieParser());
  app.use(sameOriginWrites(env));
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

/**
 * Cookie sessions are SameSite=Lax; as a second line against CSRF, refuse writes that carry
 * the session cookie from a browser on another origin. Stripe's webhook carries no cookie.
 */
export function sameOriginWrites(env: Env) {
  const allowed = new Set([...env.CORS_ORIGINS, new URL(env.APP_URL).origin]);
  return (req: Request, res: Response, next: NextFunction) => {
    if (SAFE_METHODS.has(req.method) || !req.cookies?.[SESSION_COOKIE]) return next();
    const origin = req.header("origin") ?? originOf(req.header("referer"));
    if (origin && !allowed.has(origin)) {
      res.status(403).json({ statusCode: 403, message: "Cross-origin request refused." });
      return;
    }
    next();
  };
}

function originOf(url: string | undefined) {
  if (!url) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return "null";
  }
}
