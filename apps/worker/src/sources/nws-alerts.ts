import { hailSeverity, nwsSeverity, windSeverity, type EventSignalKey } from "@frontrunner/shared";
import type { GeoJsonGeometry } from "@frontrunner/db";
import {
  httpGetJson,
  type FetchResult,
  type HttpGetJson,
  type NormalizedEvent,
  type SourceAdapter,
} from "./types";

/** NWS alert event names we turn into signals. */
const EVENT_MAP: Record<string, EventSignalKey[]> = {
  "Severe Thunderstorm Warning": ["hail", "high_wind"],
  "Tornado Warning": ["tornado"],
  "High Wind Warning": ["high_wind"],
  "Extreme Wind Warning": ["high_wind"],
  "Flash Flood Warning": ["flood"],
  "Flood Warning": ["flood"],
  "Hard Freeze Warning": ["hard_freeze"],
  "Freeze Warning": ["hard_freeze"],
  "Red Flag Warning": ["wildfire"],
  "Fire Warning": ["wildfire"],
};

export interface NwsFeature {
  id: string;
  geometry: GeoJsonGeometry | null;
  properties: {
    id: string;
    event: string;
    headline?: string | null;
    severity?: string | null;
    sent: string;
    onset?: string | null;
    expires?: string | null;
    ends?: string | null;
    areaDesc?: string;
    parameters?: Record<string, string[] | undefined>;
  };
}

const firstNumber = (values: string[] | undefined): number | null => {
  const match = values?.[0]?.match(/[\d.]+/);
  return match ? Number(match[0]) : null;
};

function severityFor(signal: EventSignalKey, f: NwsFeature): number | null {
  const p = f.properties.parameters ?? {};
  switch (signal) {
    case "hail": {
      const inches = firstNumber(p.maxHailSize);
      return inches && inches > 0 ? hailSeverity(inches) : null;
    }
    case "high_wind": {
      const mph = firstNumber(p.maxWindGust);
      return mph ? windSeverity(mph) : nwsSeverity(f.properties.severity);
    }
    case "tornado":
      return p.tornadoDetection?.[0]?.toUpperCase() === "OBSERVED" ? 1 : 0.7;
    default:
      return nwsSeverity(f.properties.severity);
  }
}

/** Pure mapping from the NWS payload to normalized events; unit tested with fixtures. */
export function parseNwsAlerts(body: { features?: NwsFeature[] }): FetchResult {
  const events: NormalizedEvent[] = [];
  let skipped = 0;

  for (const f of body.features ?? []) {
    const signals = EVENT_MAP[f.properties.event];
    // Zone-based alerts carry no polygon; resolving zone shapes is a later improvement.
    if (!signals || !f.geometry) {
      skipped++;
      continue;
    }
    for (const signal of signals) {
      const severity = severityFor(signal, f);
      if (severity === null) continue;
      events.push({
        sourceKey: "nws_alerts",
        sourceRecordId: f.properties.id,
        signal,
        severity,
        headline: f.properties.headline ?? f.properties.event,
        footprint: { kind: "geojson", geometry: f.geometry },
        occurredAt: new Date(f.properties.onset ?? f.properties.sent),
        expiresAt:
          f.properties.ends || f.properties.expires
            ? new Date((f.properties.ends ?? f.properties.expires)!)
            : null,
        sourceUrl: f.id,
        payload: {
          event: f.properties.event,
          areaDesc: f.properties.areaDesc,
          nwsSeverity: f.properties.severity,
          parameters: f.properties.parameters ?? {},
        },
      });
    }
  }
  return { events, skipped };
}

export function nwsAlertsAdapter(userAgent: string, get: HttpGetJson = httpGetJson): SourceAdapter {
  return {
    key: "nws_alerts",
    async fetch() {
      const url = new URL("https://api.weather.gov/alerts/active");
      url.searchParams.set("status", "actual");
      url.searchParams.set("message_type", "alert,update");
      url.searchParams.set("event", Object.keys(EVENT_MAP).join(","));
      // NWS asks every client to identify itself with a contact in the User-Agent.
      const body = (await get(url.toString(), { "user-agent": userAgent })) as {
        features?: NwsFeature[];
      };
      return parseNwsAlerts(body);
    },
  };
}
