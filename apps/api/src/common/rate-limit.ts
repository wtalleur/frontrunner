import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import type Redis from "ioredis";
import { REDIS } from "../redis/redis.tokens";

export interface RateLimitRule {
  /** Names the counter; routes that share a bucket share a budget. */
  bucket: string;
  limit: number;
  windowSeconds: number;
  /**
   * Who the budget belongs to. "caller" is the signed-in user, or the client IP when signed
   * out; "organization" is the active workspace (signed-in routes only); "ip" is always the IP.
   */
  per?: "caller" | "organization" | "ip";
}

const RATE_LIMIT_KEY = "rateLimit:rules";

/**
 * Caps how often one caller can hit a route. Pair it with `@UseGuards(RateLimitGuard)` listed
 * after AuthGuard, so the signed-in user is known when the guard runs.
 */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_KEY, rules);

/** 429 with Retry-After, in the same JSON shape as Nest's other errors. */
export class TooManyRequestsException extends HttpException {
  constructor() {
    super("Too many requests. Slow down and try again shortly.", HttpStatus.TOO_MANY_REQUESTS);
  }
}

/**
 * Fixed-window counters in Redis, shared by every API pod. Redis being down must not take the
 * API down, so a failed counter lets the request through (and logs).
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rules = this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rules?.length) return true;
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    for (const rule of rules) {
      const subject = subjectOf(req, rule.per ?? "caller");
      const window = Math.floor(Date.now() / 1000 / rule.windowSeconds);
      const key = `rate:v1:${rule.bucket}:${subject}:${window}`;
      let count: number;
      try {
        count = await this.redis.incr(key);
        if (count === 1) await this.redis.expire(key, rule.windowSeconds);
      } catch (err) {
        this.logger.warn(`rate limit check failed for ${rule.bucket}: ${(err as Error).message}`);
        continue;
      }
      if (count > rule.limit) {
        const resetAt = (window + 1) * rule.windowSeconds;
        res.setHeader("Retry-After", String(Math.max(1, Math.ceil(resetAt - Date.now() / 1000))));
        throw new TooManyRequestsException();
      }
    }
    return true;
  }
}

function subjectOf(req: Request, per: NonNullable<RateLimitRule["per"]>): string {
  if (per === "organization" && req.auth) return `org:${req.auth.organization.id}`;
  if (per !== "ip" && req.auth) return `user:${req.auth.user.id}`;
  return `ip:${req.ip ?? req.socket.remoteAddress ?? "unknown"}`;
}
