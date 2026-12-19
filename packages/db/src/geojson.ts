/** A GeoJSON geometry object. Kept minimal on purpose; PostGIS validates the rest. */
export interface GeoJsonGeometry {
  type: "Point" | "MultiPoint" | "LineString" | "MultiLineString" | "Polygon" | "MultiPolygon";
  coordinates: unknown;
}
