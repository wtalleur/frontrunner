import { customType } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** A GeoJSON geometry object. Kept minimal on purpose; PostGIS validates the rest. */
export interface GeoJsonGeometry {
  type: "Point" | "MultiPoint" | "LineString" | "MultiLineString" | "Polygon" | "MultiPolygon";
  coordinates: unknown;
}

/**
 * PostGIS geometry column in WGS84 (SRID 4326). Writes accept GeoJSON and reads should
 * select `ST_AsGeoJSON(column)` explicitly when the shape is needed.
 */
export const geometry = (name: string, kind: "Point" | "Geometry" = "Geometry") =>
  customType<{ data: GeoJsonGeometry; driverData: string }>({
    dataType() {
      return `geometry(${kind}, 4326)`;
    },
    toDriver(value) {
      return sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(value)}), 4326)` as unknown as string;
    },
  })(name);
