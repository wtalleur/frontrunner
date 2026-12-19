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
  /**
   * What the signal points at. "property" signals have a footprint and match households in
   * plays. "organization" signals name a buyer (a school district, a library) that published
   * a request; they are listed as open bids and never join to parcels.
   */
  target: "property" | "organization";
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
  "business_opened",
  "bid_request",
] as const;
export type EventSignalKey = (typeof EVENT_SIGNAL_KEYS)[number];

/** Signals that name an organization, not a place. Plays can't filter on these. */
export const ORGANIZATION_EVENT_SIGNAL_KEYS = ["bid_request"] as const;
export type OrganizationEventSignalKey = (typeof ORGANIZATION_EVENT_SIGNAL_KEYS)[number];
export type PropertyEventSignalKey = Exclude<EventSignalKey, OrganizationEventSignalKey>;

/** Signals with a footprint, which plays match against households. */
export const PROPERTY_EVENT_SIGNAL_KEYS = EVENT_SIGNAL_KEYS.filter(
  (k): k is PropertyEventSignalKey =>
    !(ORGANIZATION_EVENT_SIGNAL_KEYS as readonly string[]).includes(k),
) as [PropertyEventSignalKey, ...PropertyEventSignalKey[]];

export const SOURCE_KEYS = [
  "nws_alerts",
  "usgs_earthquakes",
  "noaa_mrms_hail",
  "spc_storm_reports",
  "nifc_wildfire_perimeters",
  "usac_erate_form_470",
  "openfema_declarations",
  "sam_gov_opportunities",
  "regrid_parcels",
  "socrata_permits",
  "socrata_business_licenses",
  "county_recorder_sales",
  "nrel_solar",
] as const;
export type SourceKey = (typeof SOURCE_KEYS)[number];

export interface SourceDefinition {
  key: SourceKey;
  name: string;
  /** "public_filing" is a government register of filings or requests, refreshed in bulk. */
  kind: "realtime_feed" | "bulk_dataset" | "local_portal" | "public_filing" | "paid";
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
    schedule: "*/15 * * * *",
    url: "https://www.spc.noaa.gov/climo/reports/",
    implemented: true,
    attribution: "Data from the NOAA Storm Prediction Center. Not endorsed by NOAA.",
  },
  nifc_wildfire_perimeters: {
    key: "nifc_wildfire_perimeters",
    name: "NIFC wildfire perimeters",
    kind: "realtime_feed",
    schedule: "7 * * * *",
    url: "https://data-nifc.opendata.arcgis.com/datasets/nifc::wfigs-current-interagency-fire-perimeters",
    implemented: true,
    attribution:
      "Data from the National Interagency Fire Center (WFIGS). Not endorsed by NIFC. Perimeters are estimates, not evacuation or damage maps.",
  },
  usac_erate_form_470: {
    key: "usac_erate_form_470",
    name: "E-Rate bid requests (FCC Form 470)",
    kind: "public_filing",
    schedule: "20 */6 * * *",
    url: "https://opendata.usac.org/resource/jt8s-3q52",
    implemented: true,
    attribution:
      "Data from the Universal Service Administrative Company (USAC) Open Data. Not endorsed by USAC or the FCC.",
  },
  openfema_declarations: {
    key: "openfema_declarations",
    name: "FEMA disaster declarations (OpenFEMA)",
    kind: "public_filing",
    schedule: null,
    url: "https://www.fema.gov/about/openfema/data-sets",
    implemented: false,
    attribution: "Data from FEMA's OpenFEMA API. Not endorsed by FEMA.",
  },
  sam_gov_opportunities: {
    key: "sam_gov_opportunities",
    name: "Federal contract opportunities (SAM.gov)",
    kind: "public_filing",
    schedule: null,
    url: "https://open.gsa.gov/api/get-opportunities-public-api/",
    implemented: false,
    attribution: "Data from SAM.gov, U.S. General Services Administration. Not endorsed by GSA.",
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
    name: "City building permits: Austin, Chicago (Socrata)",
    kind: "local_portal",
    schedule: "40 7 * * *",
    url: "https://dev.socrata.com",
    implemented: true,
    attribution:
      "Public records from the City of Austin and the City of Chicago open data portals. Not endorsed by either city.",
  },
  socrata_business_licenses: {
    key: "socrata_business_licenses",
    name: "New business licenses: Chicago (Socrata)",
    kind: "local_portal",
    schedule: "50 7 * * *",
    url: "https://data.cityofchicago.org/resource/r5kz-chrr",
    implemented: true,
    attribution:
      "Public records from the City of Chicago open data portal. Not endorsed by the city.",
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
  nrel_solar: {
    key: "nrel_solar",
    name: "NREL solar resource (PVWatts)",
    kind: "bulk_dataset",
    schedule: null,
    url: "https://developer.nrel.gov/docs/solar/pvwatts/",
    implemented: false,
    attribution: "Data from the National Renewable Energy Laboratory. Not endorsed by NREL.",
  },
};

export const EVENT_SIGNALS: Record<EventSignalKey, EventSignalDefinition> = {
  hail: {
    key: "hail",
    family: "event",
    label: "Hail",
    description: "Hail reported or warned over the property.",
    sources: ["nws_alerts", "noaa_mrms_hail", "spc_storm_reports"],
    trades: ["roofing", "windows_insulation", "restoration", "insurance"],
    severityNote: "Max hail size in inches, scaled so 2.5in or larger is 1.0.",
    target: "property",
  },
  high_wind: {
    key: "high_wind",
    family: "event",
    label: "High wind",
    description: "Damaging wind warned or reported over the property.",
    sources: ["nws_alerts", "spc_storm_reports"],
    trades: ["roofing", "tree_care", "restoration"],
    severityNote: "Max wind gust in mph, scaled so 90mph or more is 1.0.",
    target: "property",
  },
  tornado: {
    key: "tornado",
    family: "event",
    label: "Tornado",
    description: "Tornado warning or report covering the property.",
    sources: ["nws_alerts", "spc_storm_reports"],
    trades: ["roofing", "restoration", "tree_care", "insurance"],
    severityNote: "1.0 for an observed tornado, 0.7 for a radar-indicated warning.",
    target: "property",
  },
  flood: {
    key: "flood",
    family: "event",
    label: "Flood",
    description: "Flash flood or flood warning covering the property.",
    sources: ["nws_alerts"],
    trades: ["restoration", "foundation", "insurance"],
    severityNote: "Mapped from NWS severity: Extreme 1.0, Severe 0.75, Moderate 0.5.",
    target: "property",
  },
  hard_freeze: {
    key: "hard_freeze",
    family: "event",
    label: "Hard freeze",
    description: "Hard freeze or freeze warning, a burst-pipe risk.",
    sources: ["nws_alerts"],
    trades: ["restoration", "hvac"],
    severityNote: "Mapped from NWS severity.",
    target: "property",
  },
  earthquake: {
    key: "earthquake",
    family: "event",
    label: "Earthquake",
    description: "Felt earthquake near the property.",
    sources: ["usgs_earthquakes"],
    trades: ["foundation", "restoration", "insurance"],
    severityNote: "Magnitude scaled so M6.0 or larger is 1.0.",
    target: "property",
  },
  wildfire: {
    key: "wildfire",
    family: "event",
    label: "Wildfire",
    description: "Active fire perimeter or red flag warning near the property.",
    sources: ["nifc_wildfire_perimeters", "nws_alerts"],
    trades: ["restoration", "landscaping", "insurance"],
    severityNote: "1.0 inside a mapped fire perimeter; warnings mapped from NWS severity.",
    target: "property",
  },
  permit_filed: {
    key: "permit_filed",
    family: "event",
    label: "Permit filed",
    description: "A building permit was issued for the property.",
    sources: ["socrata_permits"],
    trades: [
      "electrical",
      "general_contracting",
      "roofing",
      "solar",
      "hvac",
      "windows_insulation",
      "landscaping",
    ],
    severityNote: "Permit valuation scaled so $50k or more is 1.0; 0.3 when none is stated.",
    target: "property",
  },
  home_sold: {
    key: "home_sold",
    family: "event",
    label: "Home sold",
    description: "The property changed hands.",
    sources: ["county_recorder_sales", "regrid_parcels"],
    trades: ["movers", "landscaping", "pest_security", "insurance", "hvac"],
    severityNote: "Always 1.0; recency carries the signal.",
    target: "property",
  },
  business_opened: {
    key: "business_opened",
    family: "event",
    label: "New business license",
    description: "A business was issued its first license at the address.",
    sources: ["socrata_business_licenses"],
    trades: ["commercial_cleaning", "signage", "insurance", "it_networking"],
    severityNote: "Always 1.0; recency carries the signal.",
    target: "property",
  },
  bid_request: {
    key: "bid_request",
    family: "event",
    label: "Open bid request",
    description: "A school, library or agency published a request for bids, with a deadline.",
    sources: ["usac_erate_form_470", "sam_gov_opportunities"],
    trades: ["it_networking"],
    severityNote: "Sites covered by the request, scaled so 50 or more is 1.0.",
    target: "organization",
  },
};
