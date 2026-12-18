import { Prisma } from "@frontrunner/db";
import type { FitFilter, ParcelFieldKey, PlayArea, PlayDefinition } from "@frontrunner/shared";

/**
 * Compiles a validated play definition into SQL over `parcels p`. Every field comes from
 * the shared allow-list and every value is bound as a parameter, so user input never
 * reaches the SQL text. Parcels with an unknown value for a filtered field do not match.
 */
const FIELD_SQL: Record<ParcelFieldKey, Prisma.Sql> = {
  yearBuilt: Prisma.sql`p.year_built`,
  lotSizeSqft: Prisma.sql`p.lot_size_sqft`,
  livingAreaSqft: Prisma.sql`p.living_area_sqft`,
  ownerOccupied: Prisma.sql`p.owner_occupied`,
  daysSinceSale: Prisma.sql`(current_date - p.last_sale_date)`,
  roofAgeYears: Prisma.sql`(extract(year from now())::int - p.roof_year)`,
  yearsSinceHvacPermit: Prisma.sql`(extract(year from now())::int - coalesce(p.last_hvac_permit_year, p.year_built))`,
  solarSunHoursPerYear: Prisma.sql`(p.features->>'solarSunHoursPerYear')::numeric`,
  roofAzimuthDeg: Prisma.sql`(p.features->>'roofAzimuthDeg')::numeric`,
  electricRateCentsKwh: Prisma.sql`(p.features->>'electricRateCentsKwh')::numeric`,
  hasSolar: Prisma.sql`(p.features->>'hasSolar')::boolean`,
  hasPool: Prisma.sql`(p.features->>'hasPool')::boolean`,
  treeCanopyPct: Prisma.sql`(p.features->>'treeCanopyPct')::numeric`,
};

export function areaCondition(area: PlayArea): Prisma.Sql {
  if (area.type === "bbox") {
    const [w, s, e, n] = area.bbox;
    return Prisma.sql`ST_Intersects(p.location, ST_MakeEnvelope(${w}, ${s}, ${e}, ${n}, 4326))`;
  }
  return Prisma.sql`p.zip IN (${Prisma.join(area.zips)})`;
}

export function fitCondition(filter: FitFilter): Prisma.Sql {
  const col = FIELD_SQL[filter.field];
  switch (filter.op) {
    case "gte":
      return Prisma.sql`${col} >= ${filter.value}`;
    case "lte":
      return Prisma.sql`${col} <= ${filter.value}`;
    case "between":
      return Prisma.sql`${col} BETWEEN ${filter.value[0]} AND ${filter.value[1]}`;
    case "eq":
      return Prisma.sql`${col} = ${filter.value}`;
  }
}

function eventMatch(signal: string, withinDays: number, minSeverity: number): Prisma.Sql {
  return Prisma.sql`(e.signal = ${signal} AND e.occurred_at >= now() - make_interval(days => ${withinDays}) AND e.severity >= ${minSeverity})`;
}

export interface CandidateRow {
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
export function buildCandidateQuery(def: PlayDefinition, limit: number): Prisma.Sql {
  const where: Prisma.Sql[] = [areaCondition(def.area), ...def.fit.map(fitCondition)];

  const eventsOf = def.events.length
    ? Prisma.join(
        def.events.map((f) => eventMatch(f.signal, f.withinDays, f.minSeverity)),
        " OR ",
      )
    : null;

  if (eventsOf) {
    where.push(
      Prisma.sql`EXISTS (SELECT 1 FROM signal_events e WHERE (${eventsOf}) AND ST_Intersects(e.footprint, p.location))`,
    );
  }

  const eventsJson = eventsOf
    ? Prisma.sql`COALESCE((
        SELECT json_agg(json_build_object('signal', e.signal, 'severity', e.severity, 'occurredAt', e.occurred_at))
        FROM signal_events e
        WHERE (${eventsOf}) AND ST_Intersects(e.footprint, p.location)
      ), '[]'::json)`
    : Prisma.sql`'[]'::json`;

  return Prisma.sql`
    SELECT p.id, p.address_line, p.city, p.state, p.zip, p.owner_name, p.year_built,
           ST_X(p.location) AS lng, ST_Y(p.location) AS lat,
           ${eventsJson} AS events
    FROM parcels p
    WHERE ${Prisma.join(where, " AND ")}
    LIMIT ${limit}
  `;
}
