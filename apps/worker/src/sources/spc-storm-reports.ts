import { hailSeverity, windSeverity, type EventSignalKey } from "@frontrunner/shared";
import {
  httpGetText,
  type FetchResult,
  type HttpGetText,
  type NormalizedEvent,
  type SourceAdapter,
} from "./types";

/**
 * Storm Prediction Center local storm reports: what spotters, police and the public actually
 * saw (hail size, wind gusts and damage, tornadoes), as daily CSV files that fill in through
 * the day. They are ground truth for the warnings NWS issues ahead of a storm.
 */
const BASE_URL = "https://www.spc.noaa.gov/climo/reports";

const KINDS = [
  { file: "hail", signal: "hail" },
  { file: "wind", signal: "high_wind" },
  { file: "torn", signal: "tornado" },
] as const satisfies readonly { file: string; signal: EventSignalKey }[];
type Kind = (typeof KINDS)[number];

/**
 * A report is one point. Homes within this distance are treated as under the same storm; it
 * is a starting value to tune against radar hail swaths (MRMS) once those are ingested.
 */
export const REPORT_RADIUS_METERS: Record<Kind["signal"], number> = {
  hail: 4000,
  high_wind: 4000,
  tornado: 2500,
};
/** A wind report with no measured gust is damage someone saw: count it as a 65 mph gust. */
const UNMEASURED_WIND_MPH = 65;

/** SPC's "convective day" runs 12:00 UTC to 11:59 UTC the next day and names its files. */
export function convectiveDay(now: Date): Date {
  const d = new Date(now.getTime() - 12 * 3_600_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

const yymmdd = (d: Date) => d.toISOString().slice(2, 10).replaceAll("-", "");

export const reportUrl = (day: Date, kind: Kind["file"]) =>
  `${BASE_URL}/${yymmdd(day)}_rpts_filtered_${kind}.csv`;

/** `hhmm` is UTC; times before 12:00 belong to the calendar day after the convective day. */
function reportTime(day: Date, hhmm: string): Date | null {
  if (!/^\d{4}$/.test(hhmm)) return null;
  const hours = Number(hhmm.slice(0, 2));
  const minutes = Number(hhmm.slice(2));
  if (hours > 23 || minutes > 59) return null;
  const base = day.getTime() + (hours < 12 ? 86_400_000 : 0);
  return new Date(base + hours * 3_600_000 + minutes * 60_000);
}

/** Pure mapping from one SPC CSV file to normalized events; unit tested with fixtures. */
export function parseSpcReports(csv: string, kind: Kind, day: Date): FetchResult {
  const events: NormalizedEvent[] = [];
  let skipped = 0;
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);

  for (const line of lines.slice(1)) {
    // Time,<magnitude>,Location,County,State,Lat,Lon,Comments: only Comments holds commas.
    const cells = line.split(",");
    const [time, magnitude, location, county, state, latText, lonText] = cells;
    const comments = cells.slice(7).join(",").trim();
    const lat = Number(latText);
    const lng = Number(lonText);
    const occurredAt = reportTime(day, time ?? "");
    if (!occurredAt || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      skipped++;
      continue;
    }

    let severity: number;
    let headline: string;
    const place = `${location?.trim()}, ${state?.trim()}`;
    const payload: Record<string, unknown> = { location, county, state, comments };
    if (kind.signal === "hail") {
      // Size is in hundredths of an inch.
      const inches = Number(magnitude) / 100;
      if (!Number.isFinite(inches) || inches <= 0) {
        skipped++;
        continue;
      }
      severity = hailSeverity(inches);
      headline = `${inches.toFixed(2)} in hail reported near ${place}`;
      payload.hailInches = inches;
    } else if (kind.signal === "high_wind") {
      const mph = Number(magnitude);
      const measured = Number.isFinite(mph) && mph > 0;
      severity = windSeverity(measured ? mph : UNMEASURED_WIND_MPH);
      headline = measured
        ? `${mph} mph wind gust reported near ${place}`
        : `Wind damage reported near ${place}`;
      payload.windMph = measured ? mph : null;
    } else {
      severity = 1;
      headline = `Tornado reported near ${place}`;
      payload.scale = magnitude === "UNK" ? null : magnitude;
    }

    events.push({
      sourceKey: "spc_storm_reports",
      // SPC gives reports no id; time and place identify one within a day's file.
      sourceRecordId: `${yymmdd(day)}:${kind.file}:${time}:${lat.toFixed(2)}:${lng.toFixed(2)}`,
      signal: kind.signal,
      severity,
      headline,
      footprint: { kind: "radius", lng, lat, radiusMeters: REPORT_RADIUS_METERS[kind.signal] },
      occurredAt,
      expiresAt: null,
      sourceUrl: reportUrl(day, kind.file),
      payload,
    });
  }
  return { events, skipped };
}

export function spcStormReportsAdapter(get: HttpGetText = httpGetText): SourceAdapter {
  return {
    key: "spc_storm_reports",
    async fetch() {
      // Today's file is still filling in; yesterday's picks up late and corrected reports.
      const today = convectiveDay(new Date());
      const days = [today, new Date(today.getTime() - 86_400_000)];
      const results = await Promise.all(
        days.flatMap((day) =>
          KINDS.map(async (kind) =>
            parseSpcReports(await get(reportUrl(day, kind.file)), kind, day),
          ),
        ),
      );
      return {
        events: results.flatMap((r) => r.events),
        skipped: results.reduce((sum, r) => sum + r.skipped, 0),
      };
    },
  };
}
