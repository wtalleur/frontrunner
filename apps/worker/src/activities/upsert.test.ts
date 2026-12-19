import { afterAll, describe, expect, it } from "vitest";
import { createDb, ensureSignalSources } from "@frontrunner/db";
import nwsFixture from "../sources/__fixtures__/nws-alerts.json";
import usacFixture from "../sources/__fixtures__/usac-form-470.json";
import usgsFixture from "../sources/__fixtures__/usgs-quakes.json";
import { parseNwsAlerts, type NwsFeature } from "../sources/nws-alerts";
import { parseForm470Rows, type UsacForm470Row } from "../sources/usac-erate-form-470";
import { parseUsgsFeed, type UsgsFeature } from "../sources/usgs-earthquakes";
import { upsertEvents } from "./index";

// Needs a migrated Postgres + PostGIS, as in CI.
const url = process.env.DATABASE_URL;

describe.skipIf(!url)("upsertEvents (Postgres)", () => {
  const handle = url ? createDb(url, { max: 2 }) : null;
  afterAll(() => handle?.close());

  it("stores polygons and buffered points, and is idempotent", async () => {
    const { prisma: db } = handle!;
    await ensureSignalSources(db);
    const events = [
      ...parseNwsAlerts(nwsFixture as unknown as { features: NwsFeature[] }).events,
      ...parseUsgsFeed(usgsFixture as unknown as { features: UsgsFeature[] }).events,
    ];
    await upsertEvents(db, events);
    await upsertEvents(db, events);

    const rows = await db.$queryRaw<
      { source_record_id: string; signal: string; kind: string; km2: number }[]
    >`
      SELECT source_record_id, signal, GeometryType(footprint) AS kind,
             ST_Area(footprint::geography) / 1e6 AS km2
      FROM signal_events
      WHERE source_record_id IN ('urn:oid:2.49.0.1.840.0.aaa', 'ok2026abcd')
      ORDER BY source_record_id, signal`;
    expect(rows.map((r) => [r.source_record_id, r.signal, r.kind])).toEqual([
      ["ok2026abcd", "earthquake", "POLYGON"],
      ["urn:oid:2.49.0.1.840.0.aaa", "hail", "MULTIPOLYGON"],
      ["urn:oid:2.49.0.1.840.0.aaa", "high_wind", "MULTIPOLYGON"],
    ]);
    // M4.6 radius is about 15km, so roughly 715 km² of footprint.
    expect(rows[0]!.km2).toBeGreaterThan(600);
    expect(rows[0]!.km2).toBeLessThan(800);
  });

  it("stores a bid request with a state and ZIP and no footprint", async () => {
    const { prisma: db } = handle!;
    await ensureSignalSources(db);
    const { events } = parseForm470Rows(
      usacFixture as UsacForm470Row[],
      new Date("2026-12-18T12:00:00Z"),
    );
    await upsertEvents(db, events);
    await upsertEvents(db, events);
    const rows = await db.$queryRaw<{ state: string; zip: string; has_shape: boolean }[]>`
      SELECT state, zip, footprint IS NOT NULL AS has_shape FROM signal_events
      WHERE source_key = 'usac_erate_form_470' AND source_record_id = '270000001'`;
    expect(rows).toEqual([{ state: "AR", zip: "72114", has_shape: false }]);
  });
});
