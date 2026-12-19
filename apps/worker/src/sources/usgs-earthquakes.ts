import { quakeSeverity } from "@frontrunner/shared";
import { httpGetJson, type FetchResult, type HttpGetJson, type SourceAdapter } from "./types";

const FEED_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson";
/** Quakes below this rarely cause damage worth an inspection. */
const MIN_MAGNITUDE = 3.5;

export interface UsgsFeature {
  id: string;
  geometry: { type: "Point"; coordinates: [number, number, number] };
  properties: {
    mag: number | null;
    place: string | null;
    time: number;
    url: string;
    title: string;
  };
}

/** Rough felt-damage radius: 10km at M4, doubling each magnitude step. */
export const quakeRadiusMeters = (mag: number) => Math.round(10_000 * 2 ** (mag - 4));

export function parseUsgsFeed(body: { features?: UsgsFeature[] }): FetchResult {
  let skipped = 0;
  const events: FetchResult["events"] = [];
  for (const f of body.features ?? []) {
    const mag = f.properties.mag;
    if (mag === null || mag < MIN_MAGNITUDE) {
      skipped++;
      continue;
    }
    const [lng, lat, depthKm] = f.geometry.coordinates;
    events.push({
      sourceKey: "usgs_earthquakes",
      sourceRecordId: f.id,
      signal: "earthquake",
      severity: quakeSeverity(mag),
      headline: f.properties.title,
      footprint: { kind: "radius", lng, lat, radiusMeters: quakeRadiusMeters(mag) },
      occurredAt: new Date(f.properties.time),
      expiresAt: null,
      sourceUrl: f.properties.url,
      payload: { magnitude: mag, place: f.properties.place, depthKm },
    });
  }
  return { events, skipped };
}

export function usgsEarthquakesAdapter(get: HttpGetJson = httpGetJson): SourceAdapter {
  return {
    key: "usgs_earthquakes",
    async fetch() {
      return parseUsgsFeed((await get(FEED_URL)) as { features?: UsgsFeature[] });
    },
  };
}
