import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  PLANS,
  type BidRequest,
  type BidRequestList,
  type BidRequestPayload,
} from "@frontrunner/shared";
import { Prisma, type DbHandle } from "@frontrunner/db";
import { Auth, OptionalAuth } from "../auth/auth.decorators";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthContext } from "../auth/auth.types";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { DB_HANDLE } from "../database/database.module";
import { CacheService } from "../redis/cache.service";

const bidsQuerySchema = z.object({
  state: z
    .string()
    .regex(/^[A-Za-z]{2}$/, "Expected a two-letter state")
    .transform((s) => s.toUpperCase())
    .optional(),
  /** A service type exactly as the source names it, e.g. "Internal Connections". */
  serviceType: z.string().min(1).max(120).optional(),
  /** Matches the buyer's name. */
  q: z.string().trim().min(2).max(80).optional(),
  limit: z.coerce.number().int().min(1).max(5000).default(100),
});
type BidsQuery = z.infer<typeof bidsQuerySchema>;

interface BidRow {
  id: string;
  source_key: string;
  source_url: string | null;
  state: string | null;
  zip: string | null;
  occurred_at: Date;
  expires_at: Date | null;
  payload: BidRequestPayload;
  total: bigint;
}

/** Escapes LIKE wildcards so a search for "100%" matches those characters literally. */
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Open bid requests: organizations that have published what they want to buy. The list is
 * public, like the Explorer; the buyer's named contact shows once the caller is signed in.
 */
@Controller("v1/bids")
@UseGuards(AuthGuard, RateLimitGuard)
@OptionalAuth()
export class BidsController {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly cache: CacheService,
  ) {}

  @Get()
  @RateLimit({ bucket: "bids", limit: 60, windowSeconds: 60 })
  async list(
    @Query(new ZodValidationPipe(bidsQuerySchema)) q: BidsQuery,
    @Auth(true) auth: AuthContext | undefined,
  ): Promise<BidRequestList> {
    // Same row caps as a play: 25 signed out and on Free, more on paid plans.
    const cap = PLANS[auth?.organization.plan ?? "free"].limits.rowsPerPlay;
    const limit = Math.min(q.limit, cap);
    const key = createHash("sha256")
      .update(JSON.stringify({ ...q, limit }))
      .digest("hex")
      .slice(0, 32);
    const list = await this.cache.getOrSet(`bids:v1:${key}`, 120, () => this.query(q, limit));
    if (auth) return list;
    // Cached with contacts; strip them per caller so one cache entry serves both.
    return {
      total: list.total,
      bids: list.bids.map((b) => ({ ...b, contact: null, technicalContact: null })),
    };
  }

  private async query(q: BidsQuery, limit: number): Promise<BidRequestList> {
    const rows = await this.handle.prisma.$queryRaw<BidRow[]>(Prisma.sql`
      SELECT id, source_key, source_url, state, zip, occurred_at, expires_at, payload,
             count(*) OVER () AS total
      FROM signal_events
      WHERE signal = 'bid_request'
        AND expires_at >= now()
        ${q.state ? Prisma.sql`AND state = ${q.state}` : Prisma.empty}
        ${
          q.serviceType
            ? Prisma.sql`AND payload->'serviceTypes' @> ${JSON.stringify([q.serviceType])}::jsonb`
            : Prisma.empty
        }
        ${q.q ? Prisma.sql`AND payload->'buyer'->>'name' ILIKE ${likePattern(q.q)}` : Prisma.empty}
      ORDER BY expires_at ASC, id
      LIMIT ${limit}
    `);
    return {
      total: rows.length ? Number(rows[0]!.total) : 0,
      bids: rows.map((r): BidRequest => ({
        ...r.payload,
        id: r.id,
        source: r.source_key,
        sourceUrl: r.source_url,
        state: r.state,
        zip: r.zip,
        postedAt: r.occurred_at.toISOString(),
        openUntil: r.expires_at?.toISOString() ?? null,
      })),
    };
  }
}
