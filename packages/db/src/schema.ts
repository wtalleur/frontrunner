import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { PlayDefinition, ScoreReason } from "@frontrunner/shared";
import { geometry } from "./geometry";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const planEnum = pgEnum("plan", ["free", "starter", "pro", "scale"]);
export const memberRoleEnum = pgEnum("member_role", ["owner", "admin", "member"]);
export const signalFamilyEnum = pgEnum("signal_family", ["event", "fit"]);
export const syncStatusEnum = pgEnum("sync_status", ["running", "succeeded", "failed"]);

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  plan: planEnum("plan").notNull().default("free"),
  creditBalance: integer("credit_balance").notNull().default(10),
  ...timestamps,
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  ...timestamps,
});

export const memberships = pgTable(
  "memberships",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("member"),
    createdAt: timestamps.createdAt,
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.userId] })],
);

// ---------------------------------------------------------------------------
// Property graph
// ---------------------------------------------------------------------------

/**
 * One row per parcel. Commonly filtered fit attributes get real columns; the long tail
 * lives in `features` (jsonb) and is promoted to a column once plays use it heavily.
 */
export const parcels = pgTable(
  "parcels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** County FIPS + assessor parcel number, the natural key across sources. */
    fips: text("fips").notNull(),
    apn: text("apn").notNull(),
    addressLine: text("address_line"),
    city: text("city"),
    state: text("state"),
    zip: text("zip"),
    location: geometry("location", "Point").notNull(),
    yearBuilt: integer("year_built"),
    lotSizeSqft: integer("lot_size_sqft"),
    livingAreaSqft: integer("living_area_sqft"),
    ownerName: text("owner_name"),
    ownerOccupied: boolean("owner_occupied"),
    lastSaleDate: date("last_sale_date", { mode: "date" }),
    lastSalePrice: integer("last_sale_price"),
    roofYear: integer("roof_year"),
    lastHvacPermitYear: integer("last_hvac_permit_year"),
    /** solarSunHoursPerYear, roofAzimuthDeg, electricRateCentsKwh, hasSolar, hasPool, treeCanopyPct ... */
    features: jsonb("features")
      .$type<Record<string, number | boolean | string>>()
      .notNull()
      .default({}),
    /** Provenance: which source last wrote this row, and from where. */
    source: text("source").notNull(),
    sourceUrl: text("source_url"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("parcels_fips_apn_uq").on(t.fips, t.apn),
    index("parcels_location_gix").using("gist", t.location),
    index("parcels_zip_idx").on(t.zip),
  ],
);

export const signalSources = pgTable("signal_sources", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  enabled: boolean("enabled").notNull().default(true),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  lastStatus: syncStatusEnum("last_status"),
  lastRowCount: integer("last_row_count"),
  lastError: text("last_error"),
  ...timestamps,
});

/** Every run of a source adapter, for monitoring ("alert when a source returns zero rows"). */
export const sourceSyncRuns = pgTable(
  "source_sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceKey: text("source_key")
      .notNull()
      .references(() => signalSources.key),
    workflowId: text("workflow_id"),
    status: syncStatusEnum("status").notNull().default("running"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    fetchedCount: integer("fetched_count"),
    upsertedCount: integer("upserted_count"),
    error: text("error"),
  },
  (t) => [index("source_sync_runs_source_started_idx").on(t.sourceKey, t.startedAt)],
);

/**
 * Event signals with their footprint. Storm alerts are polygons, quakes are buffered
 * points, permits and sales are the parcel's point. Matching is a spatial join.
 */
export const signalEvents = pgTable(
  "signal_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceKey: text("source_key")
      .notNull()
      .references(() => signalSources.key),
    sourceRecordId: text("source_record_id").notNull(),
    signal: text("signal").notNull(),
    family: signalFamilyEnum("family").notNull().default("event"),
    severity: real("severity").notNull(),
    headline: text("headline"),
    footprint: geometry("footprint").notNull(),
    parcelId: uuid("parcel_id").references(() => parcels.id, { onDelete: "set null" }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    sourceUrl: text("source_url"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    uniqueIndex("signal_events_source_record_signal_uq").on(
      t.sourceKey,
      t.sourceRecordId,
      t.signal,
    ),
    index("signal_events_footprint_gix").using("gist", t.footprint),
    index("signal_events_signal_occurred_idx").on(t.signal, t.occurredAt),
  ],
);

// ---------------------------------------------------------------------------
// Plays
// ---------------------------------------------------------------------------

export const plays = pgTable(
  "plays",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    templateSlug: text("template_slug"),
    definition: jsonb("definition").$type<PlayDefinition>().notNull(),
    alertsEnabled: boolean("alerts_enabled").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("plays_org_idx").on(t.organizationId)],
);

export const playMatches = pgTable(
  "play_matches",
  {
    playId: uuid("play_id")
      .notNull()
      .references(() => plays.id, { onDelete: "cascade" }),
    parcelId: uuid("parcel_id")
      .notNull()
      .references(() => parcels.id, { onDelete: "cascade" }),
    score: doublePrecision("score").notNull(),
    reasons: jsonb("reasons").$type<ScoreReason[]>().notNull().default([]),
    firstMatchedAt: timestamp("first_matched_at", { withTimezone: true }).notNull().defaultNow(),
    lastMatchedAt: timestamp("last_matched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.playId, t.parcelId] }),
    index("play_matches_play_score_idx").on(t.playId, t.score),
  ],
);

// ---------------------------------------------------------------------------
// Compliance
// ---------------------------------------------------------------------------

/** Households that asked not to be contacted. Checked before every unlock and send. */
export const suppressions = pgTable(
  "suppressions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parcelId: uuid("parcel_id").references(() => parcels.id, { onDelete: "cascade" }),
    email: text("email"),
    phone: text("phone"),
    reason: text("reason").notNull().default("opt_out"),
    createdAt: timestamps.createdAt,
  },
  (t) => [
    index("suppressions_parcel_idx").on(t.parcelId),
    index("suppressions_email_idx").on(sql`lower(${t.email})`),
    index("suppressions_phone_idx").on(t.phone),
  ],
);
