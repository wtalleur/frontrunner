/**
 * Fit-signal fields that plays can filter on. This is an allow-list: plays cannot
 * filter on anything else, which keeps protected traits (race, religion, familial
 * status and so on) out of targeting by construction. See docs/compliance.md.
 */
export const PARCEL_FIELDS = {
  yearBuilt: { label: "Year built", kind: "number", unit: "year" },
  lotSizeSqft: { label: "Lot size", kind: "number", unit: "sqft" },
  livingAreaSqft: { label: "Living area", kind: "number", unit: "sqft" },
  ownerOccupied: { label: "Owner-occupied", kind: "boolean" },
  daysSinceSale: { label: "Days since last sale", kind: "number", unit: "days" },
  roofAgeYears: { label: "Roof age", kind: "number", unit: "years" },
  yearsSinceHvacPermit: { label: "Years since HVAC permit", kind: "number", unit: "years" },
  solarSunHoursPerYear: { label: "Usable sun hours per year", kind: "number", unit: "hours" },
  roofAzimuthDeg: { label: "Main roof azimuth", kind: "number", unit: "degrees" },
  electricRateCentsKwh: { label: "Electric rate", kind: "number", unit: "cents/kWh" },
  hasSolar: { label: "Has solar", kind: "boolean" },
  hasPool: { label: "Has pool", kind: "boolean" },
  treeCanopyPct: { label: "Tree canopy", kind: "number", unit: "%" },
} as const;

export type ParcelFieldKey = keyof typeof PARCEL_FIELDS;
export const PARCEL_FIELD_KEYS = Object.keys(PARCEL_FIELDS) as [
  ParcelFieldKey,
  ...ParcelFieldKey[],
];
