# Architecture

## The idea in one paragraph

Everything is a **property graph**: each signal from each source is joined to a parcel, so any
combination of signals becomes a list of reachable households. **Event signals** say something
happened (hail, a permit, a sale) and are stored with a geographic footprint. **Fit signals** say a
property is a good candidate (sun, lot size, home age) and live on the parcel row. A **play** is a
saved recipe of fit filters plus event filters over an area; running it is one spatial SQL query
followed by scoring.

```
  public feeds / bulk data / paid data
                 |
        Temporal worker (apps/worker)
   schedules -> syncSourceWorkflow -> adapter -> upsert
                 |
     Postgres + PostGIS (packages/db)
   parcels (fit) <-- ST_Intersects --> signal_events (footprints)
                 |
          NestJS API (apps/api)  --- Redis (read-through cache)
   plays preview / signals / outreach (Anthropic) / geocode (Google)
                 |
          React web (apps/web)  --- Google Maps JavaScript API
```

## Components

**packages/shared** is the domain model and the single source of truth for trades, the signal
and source catalog, the play definition schema (Zod), template plays, the v0 scoring function and
outreach rules. The API validates requests with it, the worker uses its severity helpers and
workflow names, and the web app renders its labels.

**packages/db** owns the schema, written in Prisma (`prisma/schema.prisma`) with migrations in
`prisma/migrations`. PostGIS columns are `Unsupported` in Prisma, so spatial reads and writes use
`$queryRaw`/`$executeRaw` with bound parameters; everything else uses the typed client. Notable tables: `parcels` (fit attributes as columns plus a
`features` jsonb for the long tail, PostGIS point), `signal_events` (PostGIS footprint, severity
0 to 1, provenance: source URL, record id, fetch time), `signal_sources` and `source_sync_runs`
(monitoring), `plays` and `play_matches`, and `suppressions` (opt-outs). Every row from an outside
source keeps its provenance so we can show where a signal came from and delete it on request.

**Two kinds of event signal.** A _property_ signal (hail, a fire perimeter, a sale) has a
footprint and matches households through a spatial join. An _organization_ signal (an open bid
request) names a buyer and has no footprint: `signal_events.footprint` is null and the row
carries the buyer's `state` and `zip`. Plays accept only property signals
(`PROPERTY_EVENT_SIGNAL_KEYS`); organization signals are listed by `GET /api/v1/bids`, whose
payload shape is `BidRequestPayload` in `packages/shared/src/bids.ts`.

**apps/worker** runs Temporal workflows. `syncSourceWorkflow` records a run, calls the source
adapter in a heartbeating activity with retries, upserts idempotently on
`(source, record, signal)` and records the outcome. Schedules come from the cron in the shared
source catalog and are created at worker startup. Adding a source means writing an adapter
(`src/sources/*.ts`), registering it and flipping `implemented` in the catalog.

**apps/api** is NestJS. Plays compile to parameterized SQL from an allow-list of fields
(`apps/api/src/plays/play-query.ts`), so user input never reaches SQL text and protected traits
cannot be targeted. Results are scored in process and cached in Redis for five minutes. The API
starts workflows through a lazily connected Temporal client, so it keeps serving reads if
Temporal is down.

**Accounts and billing** live in the API too: WorkOS AuthKit signs people in (email or
Google), workspaces are the tenants with owner, admin and member roles, invitations and
email-domain auto-join provision people into the right workspace, and Stripe bills the Starter,
Pro and Scale plans. See [accounts-and-billing.md](accounts-and-billing.md).

**apps/web** is a Vite React app with React Router and TanStack Query. The Explorer runs template
plays and draws households and storm footprints with `@vis.gl/react-google-maps`.

## AI usage

`POST /api/v1/outreach/opener` calls Claude (`claude-opus-5-5` by default, configurable with
`ANTHROPIC_MODEL` and `ANTHROPIC_EFFORT`) through the official `@anthropic-ai/sdk`. The system
prompt is fixed and enforces the compliance rules (cite only given facts, no fear tactics, no
protected traits). Server-side refusal fallbacks are enabled; a declined request returns 422.
The route needs a signed-in user, since every call is a paid model request.

## What comes next (from the 90-day plan)

1. Regrid parcels for the two launch states, replacing the synthetic seed.
2. NOAA MRMS hail (MESH) adapter; resolve zone-only NWS alerts to shapes. (SPC storm reports
   and NIFC wildfire perimeters are live.)
3. Recorder sales; more cities in `socrata-city-records.ts` (permits and business licenses are
   live for Austin and Chicago, one config entry per city); NREL and Google Solar fit signals.
4. Accounts and auth, credits and unlocks with skip tracing and DNC scrub, Stripe billing.
5. Saved plays with alerting (a `matchPlaysWorkflow` writing `play_matches`), CRM export.
6. Won-deal feedback to replace the heuristic score per trade.
