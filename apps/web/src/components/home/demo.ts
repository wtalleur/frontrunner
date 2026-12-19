import {
  EVENT_SIGNALS,
  PARCEL_FIELDS,
  PLAY_TEMPLATES,
  type PlayTemplate,
} from "@frontrunner/shared";

/**
 * Sample results shown on the marketing page. The play names, descriptions and filters come
 * from the real templates; the households, counts and openers below are made up and the page
 * labels them as examples.
 */
export type Overlay = "storm" | "solar" | "lots" | "age";

export interface DemoReason {
  label: string;
  detail: string;
  source: string;
}

export interface DemoPlay {
  template: PlayTemplate;
  /** Short name for the trade picker. */
  trade: string;
  overlay: Overlay;
  overlayLabel: string;
  area: string;
  zip: string;
  count: string;
  countReason: string;
  house: {
    score: number;
    address: string;
    built: number;
    reasons: DemoReason[];
  };
  opener: string;
}

interface DemoExtras extends Omit<DemoPlay, "template"> {
  slug: string;
}

const EXTRAS: DemoExtras[] = [
  {
    slug: "storm-response",
    trade: "Roofing",
    overlay: "storm",
    overlayLabel: "Hail swath · 1.75 in · 2 days ago",
    area: "Broken Arrow, OK",
    zip: "74012",
    count: "312",
    countReason: "roofs over 10 years old took 1.5-inch hail or larger in the last 7 days",
    house: {
      score: 94,
      address: "2416 W Example St",
      built: 2008,
      reasons: [
        { label: "Hail", detail: "1.75 in, 2 days ago", source: "NWS" },
        { label: "Roof age", detail: "17 years", source: "Parcel record" },
        { label: "Owner-occupied", detail: "Yes", source: "Parcel record" },
      ],
    },
    opener:
      "Hi, I'm with [your company] here in Broken Arrow. The National Weather Service reported 1.75-inch hail over your street on Tuesday, and records show your roof is about 17 years old. We're doing free inspections on your block this week if you'd like one.",
  },
  {
    slug: "solar-ready-owners",
    trade: "Solar",
    overlay: "solar",
    overlayLabel: "1,400+ sun hours · south and west roofs",
    area: "Phoenix, AZ",
    zip: "85044",
    count: "1,840",
    countReason: "owner-occupied homes with strong sun, a south or west roof and no solar yet",
    house: {
      score: 91,
      address: "1630 E Sample Ave",
      built: 2001,
      reasons: [
        { label: "Sun", detail: "1,912 hrs a year", source: "Solar model" },
        { label: "Main roof", detail: "Southwest, 205°", source: "Solar model" },
        { label: "Electric rate", detail: "15.2¢ / kWh", source: "Utility tariff" },
        { label: "Has solar", detail: "No", source: "Permit history" },
      ],
    },
    opener:
      "Hi, I'm with [your company]. Your roof faces southwest and gets about 1,900 usable sun hours a year, which is among the best on your street, and local rates are now over 15¢ per kWh. Happy to drop off a no-pressure estimate of what panels would save you.",
  },
  {
    slug: "big-yards-new-owners",
    trade: "Landscaping",
    overlay: "lots",
    overlayLabel: "Lots over ½ acre · sold in the last 60 days",
    area: "Tulsa, OK",
    zip: "74137",
    count: "86",
    countReason: "lots over half an acre changed hands in the last 60 days",
    house: {
      score: 88,
      address: "9805 S Demo Ct",
      built: 1994,
      reasons: [
        { label: "Home sold", detail: "19 days ago", source: "County recorder" },
        { label: "Lot size", detail: "0.82 acres", source: "Parcel record" },
        { label: "Tree canopy", detail: "38%", source: "Canopy model" },
      ],
    },
    opener:
      "Welcome to the neighborhood! I'm with [your company], and we look after several yards on your street. With close to an acre and a lot of mature trees, the first season can be a handful. I'd be glad to walk the property and put together a simple plan.",
  },
  {
    slug: "aging-hvac-hot-zips",
    trade: "HVAC",
    overlay: "age",
    overlayLabel: "Built 2005 to 2012 · no HVAC permit in 12+ years",
    area: "Scottsdale, AZ",
    zip: "85254",
    count: "540",
    countReason: "homes built 2005 to 2012 are still on their original HVAC system",
    house: {
      score: 86,
      address: "5142 E Sample Dr",
      built: 2007,
      reasons: [
        { label: "Year built", detail: "2007", source: "Parcel record" },
        { label: "Last HVAC permit", detail: "None on file", source: "City permits" },
        { label: "Owner-occupied", detail: "Yes", source: "Parcel record" },
      ],
    },
    opener:
      "Hi, I'm with [your company]. Homes on your street were built around 2007 and most are still running their original AC, which is right when efficiency starts to drop. We're offering a free tune-up and system check before summer if that's useful.",
  },
];

export const DEMO_PLAYS: DemoPlay[] = EXTRAS.flatMap(({ slug, ...extras }) => {
  const template = PLAY_TEMPLATES.find((t) => t.slug === slug);
  return template ? [{ template, ...extras }] : [];
});

const number = (n: number, unit: string) =>
  unit === "year" ? String(n) : n.toLocaleString("en-US");

/** The real filters behind a template play, as short readable rules. */
export function recipeOf(template: PlayTemplate): { kind: "event" | "fit"; text: string }[] {
  const events = (template.definition.events ?? []).map((e) => ({
    kind: "event" as const,
    text: `${EVENT_SIGNALS[e.signal].label} in the last ${e.withinDays} days`,
  }));
  const fit = (template.definition.fit ?? []).map((f) => {
    const field = PARCEL_FIELDS[f.field];
    const unit = "unit" in field ? field.unit : "";
    const suffix = unit && unit !== "year" ? ` ${unit}` : "";
    let text: string;
    if (typeof f.value === "boolean") text = `${field.label}: ${f.value ? "yes" : "no"}`;
    else if (Array.isArray(f.value))
      text = `${field.label} ${number(f.value[0], unit)} to ${number(f.value[1], unit)}${suffix}`;
    else {
      const sign = f.op === "gte" ? "≥" : f.op === "lte" ? "≤" : "=";
      text = `${field.label} ${sign} ${number(f.value, unit)}${suffix}`;
    }
    return { kind: "fit" as const, text };
  });
  return [...events, ...fit];
}
