import type { TradeKey } from "./trades";

/**
 * Event signals say something just happened near a property (hail, a permit, a sale).
 * Fit signals say a property is a strong candidate regardless of events (good sun, big lot).
 */
export type SignalFamily = "event" | "fit";

export interface EventSignalDefinition {
  key: EventSignalKey;
  family: "event";
  label: string;
  description: string;
  /** Source adapters that emit this signal. */
  sources: SourceKey[];
  trades: TradeKey[];
  /** How severity (0..1) is derived, for display. */
  severityNote: string;
}

export const EVENT_SIGNAL_KEYS = [
  "hail",
  "high_wind",
  "tornado",
  "flood",
  "hard_freeze",
  "earthquake",
  "wildfire",
  "permit_filed",
  "home_sold",
] as const;
export type EventSignalKey = (typeof EVENT_SIGNAL_KEYS)[number];

export const SOURCE_KEYS = [
  "nws_alerts",
  "usgs_earthquakes",
  "noaa_mrms_hail",
  "spc_storm_reports",
  "regrid_parcels",
  "socrata_permits",
  "county_recorder_sales",
] as const;
export type SourceKey = (typeof SOURCE_KEYS)[number];

export interface SourceDefinition {
  key: SourceKey;
  name: string;
  kind: "realtime_feed" | "bulk_dataset" | "local_portal" | "paid";
  /** Cron expression in UTC for scheduled syncs, or null when synced on demand. */
  schedule: string | null;
  url: string;
  /** Whether an adapter is implemented in the worker today. */
  implemented: boolean;
  attribution: string;
}

export const SOURCES: Record<SourceKey, SourceDefinition> = {
  nws_alerts: {
    key: "nws_alerts",
    name: "National Weather Service alerts",
    kind: "realtime_feed",
    schedule: "*/5 * * * *",
    url: "https://api.weather.gov/alerts/active",
    implemented: true,
    attribution: "Data from the U.S. National Weather Service. Not endorsed by NOAA or NWS.",
  },
  usgs_earthquakes: {
    key: "usgs_earthquakes",
    name: "USGS earthquake feed",
    kind: "realtime_feed",
    schedule: "*/10 * * * *",
    url: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson",
    implemented: true,
    attribution: "Data from the U.S. Geological Survey. Not endorsed by USGS.",
  },
  noaa_mrms_hail: {
    key: "noaa_mrms_hail",
    name: "NOAA MRMS hail size (MESH)",
    kind: "realtime_feed",
    schedule: null,
    url: "https://registry.opendata.aws/noaa-mrms-pds/",
    implemented: false,
    attribution: "Data from NOAA MRMS via the AWS Open Data Registry. Not endorsed by NOAA.",
  },
  spc_storm_reports: {
    key: "spc_storm_reports",
    name: "SPC storm reports",
    kind: "realtime_feed",
    schedule: null,
    url: "https://www.spc.noaa.gov/climo/reports/",
    implemented: false,
    attribution: "Data from the NOAA Storm Prediction Center. Not endorsed by NOAA.",
  },
  regrid_parcels: {
    key: "regrid_parcels",
    name: "Regrid parcels and owners",
    kind: "paid",
    schedule: null,
    url: "https://regrid.com",
    implemented: false,
    attribution: "Parcel data licensed from Regrid.",
  },
  socrata_permits: {
    key: "socrata_permits",
    name: "City building permits (Socrata)",
    kind: "local_portal",
    schedule: null,
    url: "https://dev.socrata.com",
    implemented: false,
    attribution: "Public records from the issuing city.",
  },
  county_recorder_sales: {
    key: "county_recorder_sales",
    name: "County recorder deeds and sales",
    kind: "local_portal",
    schedule: null,
    url: "",
    implemented: false,
    attribution: "Public records from the county recorder.",
  },
};

export const EVENT_SIGNALS: Record<EventSignalKey, EventSignalDefinition> = {
  hail: {
    key: "hail",
    family: "event",
    label: "Hail",
    description: "Hail reported or warned over the property.",
    sources: ["nws_alerts", "noaa_mrms_hail", "spc_storm_reports"],
    trades: ["roofing", "restoration", "insurance"],
    severityNote: "Max hail size in inches, scaled so 2.5in or larger is 1.0.",
  },
  high_wind: {
    key: "high_wind",
    family: "event",
    label: "High wind",
    description: "Damaging wind warned or reported over the property.",
    sources: ["nws_alerts", "spc_storm_reports"],
    trades: ["roofing", "tree_care", "restoration"],
    severityNote: "Max wind gust in mph, scaled so 90mph or more is 1.0.",
  },
  tornado: {
    key: "tornado",
    family: "event",
    label: "Tornado",
    description: "Tornado warning or report covering the property.",
    sources: ["nws_alerts", "spc_storm_reports"],
    trades: ["roofing", "restoration", "tree_care", "insurance"],
    severityNote: "1.0 for an observed tornado, 0.7 for a radar-indicated warning.",
  },
  flood: {
    key: "flood",
    family: "event",
    label: "Flood",
    description: "Flash flood or flood warning covering the property.",
    sources: ["nws_alerts"],
    trades: ["restoration", "foundation", "insurance"],
    severityNote: "Mapped from NWS severity: Extreme 1.0, Severe 0.75, Moderate 0.5.",
  },
  hard_freeze: {
    key: "hard_freeze",
    family: "event",
    label: "Hard freeze",
    description: "Hard freeze or freeze warning, a burst-pipe risk.",
    sources: ["nws_alerts"],
    trades: ["restoration", "hvac"],
    severityNote: "Mapped from NWS severity.",
  },
  earthquake: {
    key: "earthquake",
    family: "event",
    label: "Earthquake",
    description: "Felt earthquake near the property.",
    sources: ["usgs_earthquakes"],
    trades: ["foundation", "restoration", "insurance"],
    severityNote: "Magnitude scaled so M6.0 or larger is 1.0.",
  },
  wildfire: {
    key: "wildfire",
    family: "event",
    label: "Wildfire",
    description: "Active fire perimeter or red flag warning near the property.",
    sources: ["nws_alerts"],
    trades: ["restoration", "landscaping", "insurance"],
    severityNote: "Mapped from NWS severity.",
  },
  permit_filed: {
    key: "permit_filed",
    family: "event",
    label: "Permit filed",
    description: "A building permit was filed for the property.",
    sources: ["socrata_permits"],
    trades: ["roofing", "solar", "hvac", "windows_insulation", "landscaping"],
    severityNote: "Permit valuation scaled so $50k or more is 1.0.",
  },
  home_sold: {
    key: "home_sold",
    family: "event",
    label: "Home sold",
    description: "The property changed hands.",
    sources: ["county_recorder_sales", "regrid_parcels"],
    trades: ["movers", "landscaping", "pest_security", "insurance", "hvac"],
    severityNote: "Always 1.0; recency carries the signal.",
  },
};
