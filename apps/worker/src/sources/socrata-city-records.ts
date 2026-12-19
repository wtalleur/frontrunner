import type { EventSignalKey, SourceKey } from "@frontrunner/shared";
import { permitSeverity } from "@frontrunner/shared";
import {
  httpGetJson,
  type FetchResult,
  type HttpGetJson,
  type NormalizedEvent,
  type SourceAdapter,
} from "./types";

/**
 * City records published on Socrata open-data portals: building permits and new business
 * licenses. Every city names its columns differently, so each dataset is described by a small
 * mapping below; adding a city is adding an entry, not writing an adapter.
 */
type Row = Record<string, unknown>;

export interface SocrataDataset {
  city: string;
  state: string;
  /** `https://<domain>/resource/<id>.json` */
  url: string;
  signal: Extract<EventSignalKey, "permit_filed" | "business_opened">;
  /** Column holding the date the record was issued; rows are fetched from `lookbackDays` ago. */
  dateField: string;
  lookbackDays: number;
  /** Extra SoQL condition, e.g. new licenses only (not renewals). */
  where?: string;
  map(row: Row): {
    id: string | null;
    address: string | null;
    zip: string | null;
    headline: string;
    severity: number;
    recordUrl: string | null;
    payload: Record<string, unknown>;
  };
}

const PAGE_SIZE = 5000;
const MAX_PAGES = 10;
/**
 * A record is a point at the street address. Buffering it lets it meet the parcel's own point,
 * which sits at the lot's centre, not at the kerb.
 */
export const ADDRESS_RADIUS_METERS = 30;

const str = (v: unknown): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t ? t : null;
};
const num = (v: unknown): number | null => {
  const n = Number(v);
  return v !== undefined && v !== null && v !== "" && Number.isFinite(n) ? n : null;
};

/** What kind of work a permit is for, from its type and description. Rules now; a model later. */
export const PERMIT_WORK_RULES: [work: string, pattern: RegExp][] = [
  ["solar", /\b(solar|photovoltaic|pv system)\b/i],
  ["roofing", /\b(re-?roof|roof(ing)?|shingle)/i],
  ["pool", /\b(swimming pool|pool|spa)\b/i],
  ["hvac", /\b(hvac|mechanical|furnace|air condition|a\/c|heat pump|ventilation)/i],
  ["electrical", /\b(electric(al)?|wiring|service upgrade|panel)\b/i],
  ["plumbing", /\b(plumb(ing)?|water heater|sewer|drain)/i],
  ["demolition", /\b(demo(lition)?|wreck)/i],
  ["new_construction", /\bnew (construction|building|residence|single|sfr)/i],
  ["remodel", /\b(remodel|renovat|alter(ation)?|addition|repair|interior)/i],
];

export function classifyPermit(...parts: (string | null)[]): string {
  const text = parts.filter(Boolean).join(" ");
  return PERMIT_WORK_RULES.find(([, pattern]) => pattern.test(text))?.[0] ?? "other";
}

function permit(
  city: string,
  f: {
    id: unknown;
    type: unknown;
    description: unknown;
    address: string | null;
    zip: unknown;
    valuation: unknown;
    propertyClass?: unknown;
    workClass?: unknown;
    recordUrl?: unknown;
  },
): ReturnType<SocrataDataset["map"]> {
  const type = str(f.type);
  const description = str(f.description);
  const valuation = num(f.valuation);
  const work = classifyPermit(type, str(f.workClass), description);
  return {
    id: str(f.id),
    address: f.address,
    zip: str(f.zip)?.slice(0, 5) ?? null,
    headline: `${type ?? "Permit"} issued at ${f.address ?? "an address"}, ${city}`.slice(0, 300),
    severity: permitSeverity(valuation),
    recordUrl: str(f.recordUrl),
    // The applicant and contractor names in these datasets are left behind on purpose: the
    // lead is the address, and the owner comes from the parcel record.
    payload: {
      city,
      address: f.address,
      permitType: type,
      work,
      workClass: str(f.workClass),
      propertyClass: str(f.propertyClass),
      description: description?.slice(0, 500) ?? null,
      valuationUsd: valuation,
    },
  };
}

export const PERMIT_DATASETS: SocrataDataset[] = [
  {
    city: "Austin",
    state: "TX",
    url: "https://data.austintexas.gov/resource/3syk-w9eu.json",
    signal: "permit_filed",
    dateField: "issue_date",
    lookbackDays: 14,
    map: (r) =>
      permit("Austin", {
        id: r.permit_number,
        type: r.permit_type_desc,
        description: r.description,
        address: str(r.original_address1) ?? str(r.permit_location),
        zip: r.original_zip,
        valuation: r.total_job_valuation,
        propertyClass: r.permit_class_mapped,
        workClass: r.work_class,
        recordUrl: (r.link as { url?: string } | undefined)?.url,
      }),
  },
  {
    city: "Chicago",
    state: "IL",
    url: "https://data.cityofchicago.org/resource/ydr8-5enu.json",
    signal: "permit_filed",
    dateField: "issue_date",
    lookbackDays: 14,
    map: (r) =>
      permit("Chicago", {
        id: r.id,
        type: str(r.permit_type)?.replace(/^PERMIT - /, ""),
        description: r.work_description,
        address:
          [r.street_number, r.street_direction, r.street_name].map(str).filter(Boolean).join(" ") ||
          null,
        zip: null,
        valuation: r.reported_cost,
      }),
  },
];

export const BUSINESS_LICENSE_DATASETS: SocrataDataset[] = [
  {
    city: "Chicago",
    state: "IL",
    url: "https://data.cityofchicago.org/resource/r5kz-chrr.json",
    signal: "business_opened",
    dateField: "date_issued",
    lookbackDays: 30,
    // ISSUE is a first licence at this site; renewals and changes of owner are not new demand.
    where: "application_type = 'ISSUE'",
    map: (r) => {
      // The trading name only: `legal_name` is often a sole proprietor's own name.
      const name = str(r.doing_business_as_name) ?? "A new business";
      const address = str(r.address);
      return {
        id: str(r.id),
        address,
        zip: str(r.zip_code)?.slice(0, 5) ?? null,
        headline: `${name} licensed at ${address ?? "an address"}, Chicago`.slice(0, 300),
        severity: 1,
        recordUrl: null,
        payload: {
          city: "Chicago",
          address,
          businessName: name,
          activity: str(r.business_activity)?.slice(0, 300) ?? null,
          licenseType: str(r.license_description),
        },
      };
    },
  },
];

export function datasetQuery(d: SocrataDataset, now: Date, offset: number): string {
  const since = new Date(now.getTime() - d.lookbackDays * 86_400_000).toISOString().slice(0, 10);
  const where = [
    `${d.dateField} >= '${since}'`,
    "latitude IS NOT NULL",
    ...(d.where ? [d.where] : []),
  ].join(" AND ");
  const params = new URLSearchParams({
    $where: where,
    $order: `${d.dateField} DESC, :id`,
    $limit: String(PAGE_SIZE),
    $offset: String(offset),
  });
  return `${d.url}?${params}`;
}

/** Pure mapping from one dataset's rows to normalized events; unit tested with fixtures. */
export function parseSocrataRows(
  sourceKey: SourceKey,
  d: SocrataDataset,
  rows: Row[],
): FetchResult {
  const events: NormalizedEvent[] = [];
  let skipped = 0;
  for (const row of rows) {
    const lat = num(row.latitude);
    const lng = num(row.longitude);
    const issued = str(row[d.dateField]);
    const occurredAt = issued ? new Date(`${issued.replace(/Z$/, "")}Z`) : null;
    const m = d.map(row);
    if (
      !m.id ||
      lat === null ||
      lng === null ||
      !occurredAt ||
      Number.isNaN(occurredAt.getTime())
    ) {
      skipped++;
      continue;
    }
    events.push({
      sourceKey,
      // Ids are only unique within a city's dataset.
      sourceRecordId: `${d.city.toLowerCase()}:${m.id}`,
      signal: d.signal,
      severity: m.severity,
      headline: m.headline,
      footprint: { kind: "radius", lng, lat, radiusMeters: ADDRESS_RADIUS_METERS },
      state: d.state,
      zip: m.zip,
      occurredAt,
      expiresAt: null,
      sourceUrl: m.recordUrl ?? d.url.replace(/\.json$/, ""),
      payload: m.payload,
    });
  }
  return { events, skipped };
}

export function socrataAdapter(
  key: Extract<SourceKey, "socrata_permits" | "socrata_business_licenses">,
  datasets: SocrataDataset[],
  appToken?: string,
  get: HttpGetJson = httpGetJson,
): SourceAdapter {
  return {
    key,
    async fetch() {
      const now = new Date();
      // One app token works across Socrata portals; without one, requests are throttled.
      const headers: Record<string, string> = appToken ? { "x-app-token": appToken } : {};
      const result: FetchResult = { events: [], skipped: 0 };
      for (const dataset of datasets) {
        for (let page = 0; page < MAX_PAGES; page++) {
          const rows = (await get(datasetQuery(dataset, now, page * PAGE_SIZE), headers)) as Row[];
          if (!Array.isArray(rows)) throw new Error(`${dataset.url} returned a non-array`);
          const parsed = parseSocrataRows(key, dataset, rows);
          result.events.push(...parsed.events);
          result.skipped += parsed.skipped;
          if (rows.length < PAGE_SIZE) break;
        }
      }
      return result;
    },
  };
}
