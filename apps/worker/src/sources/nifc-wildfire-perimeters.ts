import type { GeoJsonGeometry } from "@frontrunner/db";
import {
  httpGetJson,
  type FetchResult,
  type HttpGetJson,
  type NormalizedEvent,
  type SourceAdapter,
} from "./types";

/**
 * Current wildfire perimeters from the National Interagency Fire Center (WFIGS), an ArcGIS
 * feature service. A perimeter is where the fire has burned, mapped by incident teams; it is
 * an estimate, and it is not an evacuation zone or a damage assessment.
 */
const SERVICE_URL =
  "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Interagency_Perimeters_Current/FeatureServer/0/query";
const PAGE_SIZE = 500;
const MAX_PAGES = 20;
/** Smaller fires rarely reach homes and would crowd the map. */
const MIN_ACRES = 10;

const FIELDS = [
  "poly_IRWINID",
  "poly_IncidentName",
  "poly_GISAcres",
  "poly_DateCurrent",
  "attr_UniqueFireIdentifier",
  "attr_IncidentSize",
  "attr_PercentContained",
  "attr_FireDiscoveryDateTime",
  "attr_POOCounty",
  "attr_POOState",
] as const;

export interface NifcFeature {
  id?: number | string;
  geometry: GeoJsonGeometry | null;
  properties: {
    poly_IRWINID?: string | null;
    poly_IncidentName?: string | null;
    poly_GISAcres?: number | null;
    poly_DateCurrent?: number | null;
    attr_UniqueFireIdentifier?: string | null;
    attr_IncidentSize?: number | null;
    attr_PercentContained?: number | null;
    attr_FireDiscoveryDateTime?: number | null;
    attr_POOCounty?: string | null;
    attr_POOState?: string | null;
  };
}

export function perimeterQuery(offset: number): string {
  const params = new URLSearchParams({
    // Wildfires only: the service also carries prescribed burns (RX).
    where: "attr_IncidentTypeCategory = 'WF'",
    outFields: FIELDS.join(","),
    // About 11 m: plenty for matching homes, and a fraction of the full-precision payload.
    geometryPrecision: "4",
    orderByFields: "OBJECTID",
    resultOffset: String(offset),
    resultRecordCount: String(PAGE_SIZE),
    f: "geojson",
  });
  return `${SERVICE_URL}?${params}`;
}

/** Pure mapping from the feature service's GeoJSON to normalized events. */
export function parseNifcPerimeters(body: { features?: NifcFeature[] }): FetchResult {
  const events: NormalizedEvent[] = [];
  let skipped = 0;
  for (const f of body.features ?? []) {
    const p = f.properties;
    const id = p.attr_UniqueFireIdentifier ?? p.poly_IRWINID;
    const acres = p.poly_GISAcres ?? p.attr_IncidentSize ?? 0;
    const started = p.attr_FireDiscoveryDateTime ?? p.poly_DateCurrent;
    const isArea = f.geometry?.type === "Polygon" || f.geometry?.type === "MultiPolygon";
    if (!id || !f.geometry || !isArea || !started || acres < MIN_ACRES) {
      skipped++;
      continue;
    }
    const name = p.poly_IncidentName?.trim() || "Unnamed";
    const state = p.attr_POOState?.replace(/^US-/, "") ?? null;
    events.push({
      sourceKey: "nifc_wildfire_perimeters",
      sourceRecordId: id,
      signal: "wildfire",
      // Inside a mapped perimeter is the strongest form of the signal.
      severity: 1,
      headline: `${name} Fire: ${Math.round(acres).toLocaleString("en-US")} acres${
        state ? `, ${p.attr_POOCounty ? `${p.attr_POOCounty} County, ` : ""}${state}` : ""
      }`,
      footprint: { kind: "geojson", geometry: f.geometry },
      occurredAt: new Date(started),
      expiresAt: null,
      sourceUrl:
        "https://data-nifc.opendata.arcgis.com/datasets/nifc::wfigs-current-interagency-fire-perimeters",
      payload: {
        incidentName: name,
        acres: Math.round(acres),
        percentContained: p.attr_PercentContained ?? null,
        county: p.attr_POOCounty ?? null,
        state,
        perimeterUpdatedAt: p.poly_DateCurrent ? new Date(p.poly_DateCurrent).toISOString() : null,
      },
    });
  }
  return { events, skipped };
}

export function nifcWildfirePerimetersAdapter(get: HttpGetJson = httpGetJson): SourceAdapter {
  return {
    key: "nifc_wildfire_perimeters",
    async fetch() {
      const features: NifcFeature[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const body = (await get(perimeterQuery(page * PAGE_SIZE))) as {
          features?: NifcFeature[];
          error?: { message?: string };
        };
        // ArcGIS reports query errors in a 200 response.
        if (body.error) throw new Error(`NIFC perimeter query failed: ${body.error.message}`);
        const batch = body.features ?? [];
        features.push(...batch);
        if (batch.length < PAGE_SIZE) break;
      }
      return parseNifcPerimeters({ features });
    },
  };
}
