import type { EventSignalKey, SourceKey } from "@frontrunner/shared";
import type { GeoJsonGeometry } from "@frontrunner/db";

export type Footprint =
  | { kind: "geojson"; geometry: GeoJsonGeometry }
  /** A point buffered by a radius, computed in PostGIS on the geography type. */
  | { kind: "radius"; lng: number; lat: number; radiusMeters: number }
  /** No shape: the event is about an organization and is located by `state` and `zip`. */
  | { kind: "none" };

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
  /** Two-letter state and ZIP of the subject, for events located by address. */
  state?: string | null;
  zip?: string | null;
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

export type HttpGetText = (url: string, headers?: Record<string, string>) => Promise<string>;

export const httpGetText: HttpGetText = async (url, headers = {}) => {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`GET ${url} failed with HTTP ${res.status}`);
  return res.text();
};
