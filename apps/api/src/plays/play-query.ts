import { sql, type SQL } from "drizzle-orm";
import type { FitFilter, ParcelFieldKey, PlayArea, PlayDefinition } from "@frontrunner/shared";

/**
 * Compiles a validated play definition into SQL over `parcels p`. Every field comes from
 * the shared allow-list and every value is bound as a parameter, so user input never
 * reaches the SQL text. Parcels with an unknown value for a filtered field do not match.
 */
const FIELD_SQL: Record<ParcelFieldKey, SQL> = {
  yearBuilt: sql`p.year_built`,
  lotSizeSqft: sql`p.lot_size_sqft`,
  livingAreaSqft: sql`p.living_area_sqft`,
  ownerOccupied: sql`p.owner_occupied`,
  daysSinceSale: sql`(current_date - p.last_sale_date)`,
  roofAgeYears: sql`(extract(year from now())::int - p.roof_year)`,
  yearsSinceHvacPermit: sql`(extract(year from now())::int - coalesce(p.last_hvac_permit_year, p.year_built))`,
  solarSunHoursPerYear: sql`(p.features->>'solarSunHoursPerYear')::numeric`,
  roofAzimuthDeg: sql`(p.features->>'roofAzimuthDeg')::numeric`,
  electricRateCentsKwh: sql`(p.features->>'electricRateCentsKwh')::numeric`,
  hasSolar: sql`(p.features->>'hasSolar')::boolean`,
  hasPool: sql`(p.features->>'hasPool')::boolean`,
  treeCanopyPct: sql`(p.features->>'treeCanopyPct')::numeric`,
};

export function areaCondition(area: PlayArea): SQL {
  if (area.type === "bbox") {
    const [w, s, e, n] = area.bbox;
    return sql`ST_Intersects(p.location, ST_MakeEnvelope(${w}, ${s}, ${e}, ${n}, 4326))`;
  }
  return sql`p.zip IN ${area.zips}`;
}

export function fitCondition(filter: FitFilter): SQL {
  const col = FIELD_SQL[filter.field];
  switch (filter.op) {
    case "gte":
      return sql`${col} >= ${filter.value}`;
    case "lte":
      return sql`${col} <= ${filter.value}`;
    case "between":
      return sql`${col} BETWEEN ${filter.value[0]} AND ${filter.value[1]}`;
    case "eq":
      return sql`${col} = ${filter.value}`;
  }
}

function eventMatch(signal: string, withinDays: number, minSeverity: number): SQL {
  return sql`(e.signal = ${signal} AND e.occurred_at >= now() - make_interval(days => ${withinDays}) AND e.severity >= ${minSeverity})`;
}

export interface CandidateRow extends Record<string, unknown> {
  id: string;
  address_line: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  owner_name: string | null;
  year_built: number | null;
  lng: number;
  lat: number;
  events: Array<{ signal: string; severity: number; occurredAt: string }>;
}

/** Candidate households for a play, with the events that touched each one. */
export function buildCandidateQuery(def: PlayDefinition, limit: number): SQL {
  const where: SQL[] = [areaCondition(def.area), ...def.fit.map(fitCondition)];

  const eventsOf = def.events.length
    ? sql.join(
        def.events.map((f) => eventMatch(f.signal, f.withinDays, f.minSeverity)),
        sql` OR `,
      )
    : null;

  if (eventsOf) {
    where.push(
      sql`EXISTS (SELECT 1 FROM signal_events e WHERE (${eventsOf}) AND ST_Intersects(e.footprint, p.location))`,
    );
  }

  const eventsJson = eventsOf
    ? sql`COALESCE((
        SELECT json_agg(json_build_object('signal', e.signal, 'severity', e.severity, 'occurredAt', e.occurred_at))
        FROM signal_events e
        WHERE (${eventsOf}) AND ST_Intersects(e.footprint, p.location)
      ), '[]'::json)`
    : sql`'[]'::json`;

  return sql`
    SELECT p.id, p.address_line, p.city, p.state, p.zip, p.owner_name, p.year_built,
           ST_X(p.location) AS lng, ST_Y(p.location) AS lat,
           ${eventsJson} AS events
    FROM parcels p
    WHERE ${sql.join(where, sql` AND `)}
    LIMIT ${limit}
  `;
}
