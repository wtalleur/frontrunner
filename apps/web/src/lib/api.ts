import type { PlayArea, PlayTemplate, ScoreReason, SourceDefinition } from "@frontrunner/shared";

export interface Household {
  parcelId: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  owner: string | null;
  yearBuilt: number | null;
  location: { lat: number; lng: number };
  score: number;
  reasons: ScoreReason[];
}

export interface PlayRunResult {
  total: number;
  truncated: boolean;
  households: Household[];
}

export interface SourceStatus extends SourceDefinition {
  enabled: boolean;
  lastSyncAt: string | null;
  lastStatus: "running" | "succeeded" | "failed" | null;
  lastRowCount: number | null;
  lastError: string | null;
}

export interface EventFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    id: string;
    geometry: unknown;
    properties: { signal: string; severity: number; headline: string | null; occurredAt: string };
  }>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(res.status, body.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  templates: () => request<PlayTemplate[]>("/v1/plays/templates"),
  runTemplate: (slug: string, area: PlayArea) =>
    request<PlayRunResult>(`/v1/plays/templates/${encodeURIComponent(slug)}/preview`, {
      method: "POST",
      body: JSON.stringify({ area }),
    }),
  sources: () => request<SourceStatus[]>("/v1/signals/sources"),
  events: (bbox: [number, number, number, number], sinceHours = 168) =>
    request<EventFeatureCollection>(
      `/v1/signals/events?bbox=${bbox.join(",")}&sinceHours=${sinceHours}`,
    ),
};
