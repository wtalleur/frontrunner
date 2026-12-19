import { describe, expect, it, vi } from "vitest";
import nwsFixture from "./__fixtures__/nws-alerts.json";
import usgsFixture from "./__fixtures__/usgs-quakes.json";
import { nwsAlertsAdapter, parseNwsAlerts, type NwsFeature } from "./nws-alerts";
import { parseUsgsFeed, quakeRadiusMeters, type UsgsFeature } from "./usgs-earthquakes";

describe("NWS alerts adapter", () => {
  const result = parseNwsAlerts(nwsFixture as unknown as { features: NwsFeature[] });

  it("splits a severe thunderstorm warning into hail and wind signals", () => {
    const storm = result.events.filter((e) => e.sourceRecordId.endsWith("aaa"));
    expect(storm.map((e) => e.signal).sort()).toEqual(["hail", "high_wind"]);
    expect(storm.find((e) => e.signal === "hail")?.severity).toBeCloseTo(0.7); // 1.75in / 2.5in
    expect(storm.find((e) => e.signal === "high_wind")?.severity).toBeCloseTo(0.6); // (70-40)/50
  });

  it("scores an observed tornado at full severity", () => {
    const tornado = result.events.find((e) => e.signal === "tornado");
    expect(tornado?.severity).toBe(1);
    expect(tornado?.occurredAt.toISOString()).toBe("2026-05-08T21:30:00.000Z");
  });

  it("skips alerts without a polygon and events we do not track", () => {
    expect(result.skipped).toBe(2);
    expect(result.events).toHaveLength(3);
  });

  it("keeps provenance on every event", () => {
    for (const e of result.events)
      expect(e.sourceUrl).toMatch(/^https:\/\/api\.weather\.gov\/alerts\//);
  });

  it("identifies itself to NWS with the configured User-Agent", async () => {
    const get = vi.fn().mockResolvedValue({ features: [] });
    await nwsAlertsAdapter("Frontrunner (test@example.com)", get).fetch();
    const [url, headers] = get.mock.calls[0]!;
    expect(url).toContain("status=actual");
    expect(headers).toEqual({ "user-agent": "Frontrunner (test@example.com)" });
  });
});

describe("USGS earthquakes adapter", () => {
  it("keeps quakes at M3.5 and above with a magnitude-based radius", () => {
    const { events, skipped } = parseUsgsFeed(
      usgsFixture as unknown as { features: UsgsFeature[] },
    );
    expect(skipped).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]!.footprint).toEqual({
      kind: "radius",
      lng: -97.5,
      lat: 35.9,
      radiusMeters: quakeRadiusMeters(4.6),
    });
    expect(quakeRadiusMeters(4)).toBe(10_000);
    expect(quakeRadiusMeters(5)).toBe(20_000);
  });
});
