import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import {
  EVENT_SIGNALS,
  EVENT_SIGNAL_KEYS,
  PARCEL_FIELDS,
  SOURCES,
  bboxSchema,
} from "@frontrunner/shared";
import { Prisma, type DbHandle } from "@frontrunner/db";
import { DB_HANDLE } from "../database/database.module";
import { CacheService } from "../redis/cache.service";
import { RateLimit, RateLimitGuard } from "../common/rate-limit";
import { ZodValidationPipe } from "../common/zod-validation.pipe";

const eventsQuerySchema = z.object({
  bbox: z
    .string()
    .transform((s) => s.split(",").map(Number))
    .pipe(bboxSchema),
  signal: z.enum(EVENT_SIGNAL_KEYS).optional(),
  sinceHours: z.coerce
    .number()
    .int()
    .min(1)
    .max(24 * 30)
    .default(72),
});
type EventsQuery = z.infer<typeof eventsQuerySchema>;

@Controller("v1/signals")
export class SignalsController {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly cache: CacheService,
  ) {}

  /** Everything a client needs to render signal pickers and the source catalog. */
  @Get("catalog")
  catalog() {
    return {
      eventSignals: Object.values(EVENT_SIGNALS),
      parcelFields: PARCEL_FIELDS,
      sources: Object.values(SOURCES),
    };
  }

  /** Live source health: last sync, status and row counts (coverage shown honestly). */
  @Get("sources")
  async sources() {
    const rows = await this.handle.prisma.signalSource.findMany({ orderBy: { key: "asc" } });
    return rows.map((row) => ({ ...SOURCES[row.key as keyof typeof SOURCES], ...row }));
  }

  /** Event footprints in a map viewport, as a GeoJSON FeatureCollection. */
  @Get("events")
  @UseGuards(RateLimitGuard)
  @RateLimit({ bucket: "signal-events", limit: 120, windowSeconds: 60, per: "ip" })
  events(@Query(new ZodValidationPipe(eventsQuerySchema)) q: EventsQuery) {
    const key = `signal-events:v1:${q.bbox.map((n) => n.toFixed(3)).join(",")}:${q.signal ?? "all"}:${q.sinceHours}`;
    return this.cache.getOrSet(key, 60, async () => {
      const [w, s, e, n] = q.bbox;
      const rows = await this.handle.prisma.$queryRaw<{ feature: unknown }[]>(Prisma.sql`
        SELECT json_build_object(
          'type', 'Feature',
          'id', id,
          'geometry', ST_AsGeoJSON(ST_SimplifyPreserveTopology(footprint, 0.001))::json,
          'properties', json_build_object(
            'signal', signal, 'severity', severity, 'headline', headline,
            'occurredAt', occurred_at, 'expiresAt', expires_at, 'source', source_key, 'sourceUrl', source_url
          )
        ) AS feature
        FROM signal_events
        WHERE footprint && ST_MakeEnvelope(${w}, ${s}, ${e}, ${n}, 4326)
          AND occurred_at >= now() - make_interval(hours => ${q.sinceHours})
          ${q.signal ? Prisma.sql`AND signal = ${q.signal}` : Prisma.empty}
        ORDER BY occurred_at DESC
        LIMIT 2000
      `);
      return { type: "FeatureCollection", features: rows.map((r) => r.feature) };
    });
  }
}
