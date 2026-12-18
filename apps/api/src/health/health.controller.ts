import { Controller, Get, HttpException, HttpStatus, Inject } from "@nestjs/common";
import { sql } from "drizzle-orm";
import type Redis from "ioredis";
import type { DbHandle } from "@frontrunner/db";
import { DB_HANDLE } from "../database/database.module";
import { REDIS } from "../redis/redis.tokens";

@Controller()
export class HealthController {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Liveness: the process is up. Kubernetes restarts the pod when this fails. */
  @Get("healthz")
  live() {
    return { status: "ok" };
  }

  /** Readiness: dependencies are reachable. Kubernetes stops routing traffic when this fails. */
  @Get("readyz")
  async ready() {
    const checks = await Promise.allSettled([
      this.handle.db.execute(sql`select 1`),
      this.redis.ping(),
    ]);
    const result = {
      postgres: checks[0].status === "fulfilled" ? "ok" : "down",
      redis: checks[1].status === "fulfilled" ? "ok" : "down",
    };
    if (Object.values(result).some((v) => v !== "ok")) {
      throw new HttpException(
        { status: "degraded", checks: result },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { status: "ok", checks: result };
  }
}
