import { heartbeat, log } from "@temporalio/activity";
import { ApplicationFailure } from "@temporalio/common";
import type { SourceKey, SyncSourceResult } from "@frontrunner/shared";
import { Prisma, type Database } from "@frontrunner/db";
import type { NormalizedEvent, SourceAdapter } from "../sources/types";

const BATCH_SIZE = 200;

function footprintSql(e: NormalizedEvent): Prisma.Sql {
  if (e.footprint.kind === "none") return Prisma.sql`NULL::geometry`;
  return e.footprint.kind === "geojson"
    ? Prisma.sql`ST_Multi(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(e.footprint.geometry)}), 4326)))`
    : Prisma.sql`ST_Buffer(ST_SetSRID(ST_MakePoint(${e.footprint.lng}, ${e.footprint.lat}), 4326)::geography, ${e.footprint.radiusMeters})::geometry`;
}

/**
 * Idempotent upsert keyed on (source, record, signal), so retries and re-syncs are safe.
 * Footprints are PostGIS, which the Prisma client cannot write, so this is raw SQL.
 */
export async function upsertEvents(
  db: Database,
  events: NormalizedEvent[],
  onProgress: (upserted: number) => void = () => {},
): Promise<number> {
  let upserted = 0;
  for (let i = 0; i < events.length; i += BATCH_SIZE) {
    const values = events.slice(i, i + BATCH_SIZE).map(
      (e) => Prisma.sql`(${e.sourceKey}, ${e.sourceRecordId}, ${e.signal}, 'event'::signal_family,
        ${e.severity}, ${e.headline}, ${footprintSql(e)}, ${e.occurredAt.toISOString()}::timestamptz,
        ${e.expiresAt?.toISOString() ?? null}::timestamptz, ${JSON.stringify(e.payload)}::jsonb,
        ${e.sourceUrl}, now(), ${e.state ?? null}, ${e.zip ?? null})`,
    );
    upserted += await db.$executeRaw`
      INSERT INTO signal_events (source_key, source_record_id, signal, family, severity, headline,
        footprint, occurred_at, expires_at, payload, source_url, fetched_at, state, zip)
      VALUES ${Prisma.join(values)}
      ON CONFLICT (source_key, source_record_id, signal) DO UPDATE SET
        severity = EXCLUDED.severity,
        headline = EXCLUDED.headline,
        footprint = EXCLUDED.footprint,
        state = EXCLUDED.state,
        zip = EXCLUDED.zip,
        occurred_at = EXCLUDED.occurred_at,
        expires_at = EXCLUDED.expires_at,
        payload = EXCLUDED.payload,
        source_url = EXCLUDED.source_url,
        fetched_at = EXCLUDED.fetched_at`;
    onProgress(upserted);
  }
  return upserted;
}

export function createActivities(
  db: Database,
  registry: Partial<Record<SourceKey, SourceAdapter>>,
) {
  return {
    async startSyncRun(sourceKey: SourceKey, workflowId: string): Promise<string> {
      const run = await db.sourceSyncRun.create({
        data: { sourceKey, workflowId },
        select: { id: true },
      });
      return run.id;
    },

    async fetchAndStore(sourceKey: SourceKey): Promise<Omit<SyncSourceResult, "sourceKey">> {
      const adapter = registry[sourceKey];
      if (!adapter) {
        throw ApplicationFailure.nonRetryable(
          `No adapter registered for ${sourceKey}`,
          "NoAdapter",
        );
      }
      const { events, skipped } = await adapter.fetch();
      log.info("fetched source", { sourceKey, events: events.length, skipped });
      const upserted = await upsertEvents(db, events, (n) => heartbeat({ upserted: n }));
      return { fetched: events.length, upserted };
    },

    async finishSyncRun(
      runId: string,
      sourceKey: SourceKey,
      outcome: { ok: true; fetched: number; upserted: number } | { ok: false; error: string },
    ): Promise<void> {
      const now = new Date();
      const status = outcome.ok ? "succeeded" : "failed";
      await db.$transaction([
        db.sourceSyncRun.update({
          where: { id: runId },
          data: {
            status,
            finishedAt: now,
            fetchedCount: outcome.ok ? outcome.fetched : null,
            upsertedCount: outcome.ok ? outcome.upserted : null,
            error: outcome.ok ? null : outcome.error,
          },
        }),
        db.signalSource.update({
          where: { key: sourceKey },
          data: {
            lastSyncAt: now,
            lastStatus: status,
            lastRowCount: outcome.ok ? outcome.fetched : null,
            lastError: outcome.ok ? null : outcome.error,
          },
        }),
      ]);
      // A live feed that suddenly returns nothing usually means the source changed shape.
      if (outcome.ok && outcome.fetched === 0) log.warn("source returned zero rows", { sourceKey });
    },
  };
}

export type Activities = ReturnType<typeof createActivities>;
