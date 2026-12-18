import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, ensureSignalSources } from "@frontrunner/db";
import nwsFixture from "../sources/__fixtures__/nws-alerts.json";
import usgsFixture from "../sources/__fixtures__/usgs-quakes.json";
import { parseNwsAlerts, type NwsFeature } from "../sources/nws-alerts";
import { parseUsgsFeed, type UsgsFeature } from "../sources/usgs-earthquakes";
import { upsertEvents } from "./index";

// Needs a migrated Postgres + PostGIS, as in CI.
const url = process.env.DATABASE_URL;

describe.skipIf(!url)("upsertEvents (Postgres)", () => {
  const handle = url ? createDb(url, { max: 2 }) : null;
  afterAll(() => handle?.close());

  it("stores polygons and buffered points, and is idempotent", async () => {
    const { db } = handle!;
    await ensureSignalSources(db);
    const events = [
      ...parseNwsAlerts(nwsFixture as unknown as { features: NwsFeature[] }).events,
      ...parseUsgsFeed(usgsFixture as unknown as { features: UsgsFeature[] }).events,
    ];
    await upsertEvents(db, events);
    await upsertEvents(db, events);

    const rows = await db.execute<{
      source_record_id: string;
      signal: string;
      kind: string;
      km2: number;
    }>(sql`
      SELECT source_record_id, signal, GeometryType(footprint) AS kind,
             ST_Area(footprint::geography) / 1e6 AS km2
      FROM signal_events
      WHERE source_record_id IN ('urn:oid:2.49.0.1.840.0.aaa', 'ok2026abcd')
      ORDER BY source_record_id, signal`);
    expect(rows.rows.map((r) => [r.source_record_id, r.signal, r.kind])).toEqual([
      ["ok2026abcd", "earthquake", "POLYGON"],
      ["urn:oid:2.49.0.1.840.0.aaa", "hail", "MULTIPOLYGON"],
      ["urn:oid:2.49.0.1.840.0.aaa", "high_wind", "MULTIPOLYGON"],
    ]);
    // M4.6 radius is about 15km, so roughly 715 km² of footprint.
    expect(rows.rows[0]!.km2).toBeGreaterThan(600);
    expect(rows.rows[0]!.km2).toBeLessThan(800);
  });
});
