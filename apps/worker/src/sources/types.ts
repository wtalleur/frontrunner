import type { EventSignalKey, SourceKey } from "@frontrunner/shared";
import type { GeoJsonGeometry } from "@frontrunner/db";

export type Footprint =
  | { kind: "geojson"; geometry: GeoJsonGeometry }
  /** A point buffered by a radius, computed in PostGIS on the geography type. */
  | { kind: "radius"; lng: number; lat: number; radiusMeters: number };

/** What every source adapter produces: one row per (record, signal). */
export interface NormalizedEvent {
  sourceKey: SourceKey;
  sourceRecordId: string;
  signal: EventSignalKey;
  severity: number;
  headline: string | null;
  footprint: Footprint;
  occurredAt: Date;
  expiresAt: Date | null;
  sourceUrl: string | null;
  payload: Record<string, unknown>;
}

export interface FetchResult {
  events: NormalizedEvent[];
  /** Records the source returned that we could not use (no geometry, unknown type). */
  skipped: number;
}

export interface SourceAdapter {
  key: SourceKey;
  fetch(): Promise<FetchResult>;
}

export type HttpGetJson = (url: string, headers?: Record<string, string>) => Promise<unknown>;

export const httpGetJson: HttpGetJson = async (url, headers = {}) => {
  const res = await fetch(url, {
    headers: { accept: "application/geo+json, application/json", ...headers },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GET ${url} failed with HTTP ${res.status}`);
  return res.json();
};
