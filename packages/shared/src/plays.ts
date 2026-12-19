import { z } from "zod";
import { PARCEL_FIELD_KEYS, PARCEL_FIELDS } from "./parcel-fields";
import { PROPERTY_EVENT_SIGNAL_KEYS } from "./signals";
import { TRADE_KEYS } from "./trades";

const zipCode = z.string().regex(/^\d{5}$/, "Expected a 5-digit ZIP code");

/** [west, south, east, north] in WGS84 degrees. */
export const bboxSchema = z
  .tuple([
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
  ])
  .refine(([w, s, e, n]) => w < e && s < n, "bbox must be [west, south, east, north]");
export type BBox = z.infer<typeof bboxSchema>;

/**
 * Widest map area one play can cover, in degrees per side (about 140 miles north to south):
 * a metro, not a continent, so one public request can't make the database scan every parcel.
 */
export const MAX_PLAY_BBOX_DEGREES = 2;

const playBboxSchema = bboxSchema.refine(
  ([w, s, e, n]) => e - w <= MAX_PLAY_BBOX_DEGREES && n - s <= MAX_PLAY_BBOX_DEGREES,
  `A play area can be at most ${MAX_PLAY_BBOX_DEGREES} degrees on each side`,
);

export const playAreaSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bbox"), bbox: playBboxSchema }),
  z.object({ type: z.literal("zips"), zips: z.array(zipCode).min(1).max(100) }),
]);
export type PlayArea = z.infer<typeof playAreaSchema>;

const numberOps = z.discriminatedUnion("op", [
  z.object({ field: z.enum(PARCEL_FIELD_KEYS), op: z.literal("gte"), value: z.number() }),
  z.object({ field: z.enum(PARCEL_FIELD_KEYS), op: z.literal("lte"), value: z.number() }),
  z.object({
    field: z.enum(PARCEL_FIELD_KEYS),
    op: z.literal("between"),
    value: z.tuple([z.number(), z.number()]),
  }),
  z.object({
    field: z.enum(PARCEL_FIELD_KEYS),
    op: z.literal("eq"),
    value: z.union([z.number(), z.boolean()]),
  }),
]);

/**
 * Boolean fields only take `eq` with true or false, and number fields only take numbers, so a
 * mismatched filter is a 400 here instead of a SQL cast error at query time.
 */
export const fitFilterSchema = numberOps.superRefine((f, ctx) => {
  const isBoolField = PARCEL_FIELDS[f.field].kind === "boolean";
  const isBoolValue = typeof f.value === "boolean";
  if (isBoolField !== isBoolValue || (isBoolField && f.op !== "eq")) {
    ctx.addIssue({
      code: "custom",
      path: ["value"],
      message: isBoolField
        ? `${f.field} is yes/no: use op "eq" with true or false`
        : `${f.field} is a number: use a numeric value`,
    });
  }
});
export type FitFilter = z.infer<typeof fitFilterSchema>;

export const eventFilterSchema = z.object({
  /** Only signals with a footprint: an open bid names an organization, not a household. */
  signal: z.enum(PROPERTY_EVENT_SIGNAL_KEYS),
  withinDays: z.number().int().min(1).max(365),
  minSeverity: z.number().min(0).max(1).default(0),
  /** Relative importance in the score. */
  weight: z.number().min(0).max(10).default(1),
});
export type EventFilter = z.infer<typeof eventFilterSchema>;

export const playDefinitionSchema = z
  .object({
    trade: z.enum(TRADE_KEYS),
    area: playAreaSchema,
    fit: z.array(fitFilterSchema).max(20).default([]),
    /** A household matches when ANY listed event fired (and all fit filters pass). */
    events: z.array(eventFilterSchema).max(10).default([]),
  })
  .refine((d) => d.fit.length + d.events.length > 0, "A play needs at least one signal");
export type PlayDefinition = z.infer<typeof playDefinitionSchema>;
export type PlayDefinitionInput = z.input<typeof playDefinitionSchema>;

export interface PlayTemplate {
  slug: string;
  name: string;
  description: string;
  pack: "storm" | "solar" | "outdoor" | "home";
  /** Everything except the area, which the user supplies. */
  definition: Omit<PlayDefinitionInput, "area">;
}

export const PLAY_TEMPLATES: PlayTemplate[] = [
  {
    slug: "storm-response",
    name: "Storm response",
    description:
      "Hail or damaging wind in the last 7 days over homes with roofs older than 10 years.",
    pack: "storm",
    definition: {
      trade: "roofing",
      fit: [{ field: "roofAgeYears", op: "gte", value: 10 }],
      events: [
        { signal: "hail", withinDays: 7, minSeverity: 0.4, weight: 3 },
        { signal: "high_wind", withinDays: 7, minSeverity: 0.5, weight: 2 },
        { signal: "tornado", withinDays: 7, weight: 3 },
      ],
    },
  },
  {
    slug: "solar-ready-owners",
    name: "Solar-ready owners",
    description:
      "Strong sun, south or west roof, high electric rates, owner-occupied, no solar yet.",
    pack: "solar",
    definition: {
      trade: "solar",
      fit: [
        { field: "solarSunHoursPerYear", op: "gte", value: 1400 },
        { field: "roofAzimuthDeg", op: "between", value: [135, 285] },
        { field: "electricRateCentsKwh", op: "gte", value: 14 },
        { field: "ownerOccupied", op: "eq", value: true },
        { field: "hasSolar", op: "eq", value: false },
      ],
      events: [],
    },
  },
  {
    slug: "big-yards-new-owners",
    name: "Big yards, new owners",
    description: "Lots over half an acre that sold in the last 60 days.",
    pack: "outdoor",
    definition: {
      trade: "landscaping",
      fit: [
        { field: "lotSizeSqft", op: "gte", value: 21780 },
        { field: "daysSinceSale", op: "lte", value: 60 },
      ],
      events: [],
    },
  },
  {
    slug: "aging-hvac-hot-zips",
    name: "Aging HVAC",
    description: "Homes built 2005 to 2012 with no HVAC permit in 12 or more years.",
    pack: "home",
    definition: {
      trade: "hvac",
      fit: [
        { field: "yearBuilt", op: "between", value: [2005, 2012] },
        { field: "yearsSinceHvacPermit", op: "gte", value: 12 },
      ],
      events: [],
    },
  },
];

export function getPlayTemplate(slug: string): PlayTemplate | undefined {
  return PLAY_TEMPLATES.find((t) => t.slug === slug);
}
