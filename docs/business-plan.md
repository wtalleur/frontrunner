# Frontrunner AI: business plan

Reviewed 18 December 2026 against `main` at bc283a0. First written 21 November 2026 as a
[Claude doc](https://claude.ai/artifact/RyJn9YJcE62wwsjwvS7TaM); this file is now the maintained
copy. Where the plan and the code disagreed, the code won, and
[the last section](#what-changed-in-this-review) lists every such change. Market, competitor and
pricing research is carried over from November and was not re-checked.

Updated 19 December 2026 for the source expansion: five more live sources (SPC storm reports,
NIFC wildfire perimeters, city building permits, new business licenses, E-Rate bid requests)
and a new kind of signal, the open bid request, which points at an organization that is buying,
not at a household.

Related: [plg-marketing-plan.md](plg-marketing-plan.md), [architecture.md](architecture.md),
[accounts-and-billing.md](accounts-and-billing.md), [compliance.md](compliance.md).

## Brand

**Frontrunner AI**, at [getfrontrunner.ai](https://getfrontrunner.ai). The seller who reaches a
household first usually wins the job; Frontrunner puts its customers first in line, before the
homeowner starts searching and before competitors show up.

- **Name:** Frontrunner AI in legal and launch copy; Frontrunner for short in the product.
- **Domain:** getfrontrunner.ai (owned, DNS on Porkbun). The marketing page, the app and the API
  share one host: the app at `/explorer`, the API under `/api/v1`. `www` points to the same place
  and `staging.getfrontrunner.ai` is the staging environment. City × signal SEO pages and
  homeowner reports will live on the same domain.
- **Tagline:** _Know which homes need you before they start looking._ This is the headline on
  the landing page and the footer line. Alternatives to test: _Be first to every customer who
  needs you_ and _Get there before the search_.
- **Product words:** signals, plays and Signal Explorer stay as they are; they describe the
  product without leaning on the brand.
- **Before launch:** run a USPTO search for "Frontrunner" in software and data classes (9, 35
  and 42) and claim social handles. Frontrunner is a common word, so "Frontrunner AI" with a logo
  may be the registrable form.

## Executive summary

Frontrunner AI is a signal-based lead generation platform for B2B2C companies, the businesses
that sell to households: it joins public datasets to every property, then tells a seller which
homes need them now, who owns them and how to reach them.

- **Two kinds of signals.** _Event signals_ say something just happened (hail, a permit, a
  sale). _Fit signals_ say a property is a strong candidate (good sun for solar, a big lot for
  landscaping, an aging home for HVAC).
- **Plays, not lists.** A play combines signals ("south-facing roof + high electric rates +
  owner-occupied + no solar"), and Frontrunner returns scored households with the reasons each
  one matched.
- **AI where it earns its cost.** Claude writes the outreach opener for a household, citing only
  the signals that fired. Scoring is a transparent formula today; won-deal feedback will replace
  it per trade. Plain-language questions about a territory are a later feature.
- **Open bids, a second kind of demand.** Some buyers publish what they want: schools and
  libraries must post a request (FCC Form 470) and wait 28 days before buying internet service or
  network gear with E-Rate funding. Frontrunner lists every request still open. It is the same
  idea, public data that says who needs a seller now, with the inference removed.
- **Positioning:** what Apollo and Clay did for B2B prospecting, for businesses that sell to
  consumers and win them by knocking doors, mailing and calling.
- **Motion:** product-led. A free Signal Explorer shows any seller the demand in their area in
  under a minute, with template plays for their trade. They pay to unlock owners, alerts and
  outreach.
- **Model:** subscription plus credits. Contact data costs pennies, so gross margin can stay
  above 75%.
- **Year-one goal:** 1,000 paying accounts across three launch verticals at about $175 average
  monthly revenue, roughly $2.1M ARR.

**Where the build stands.** The foundation is in place: the property graph, two live real-time
sources at first and seven now, the public Signal Explorer with four template plays, a public list of about 3,200 open E-Rate bid
requests, AI openers, sign-in and workspaces, and Stripe billing for the four plans. Not built yet: real parcel and owner data
(the database holds synthetic seed parcels), radar hail size, sales records, permits beyond two cities, contact
unlocks and credits, DNC scrubbing, saved plays and alerts, exports and sending outreach. Nothing
is deployed. See [Product status](#product-status).

## Problem and opportunity

B2C sellers buy shared, recycled leads from the same marketplaces as their competitors, while
the most useful demand signals sit unused in public data.

- **Intent and fit are public.** Storm paths, permits, deeds, solar potential, lot sizes, home
  ages and local energy prices are all published by governments. They predict who will buy long
  before anyone searches.
- **The data is scattered and messy.** It lives in thousands of city and county portals, federal
  datasets and imagery, each with its own format. No small seller can stitch it together.
- **Existing tools cover one signal or one buyer.** Hail-map tools serve roofers, permit
  scrapers serve a few metros, and property platforms like PropStream serve investors. Nobody
  offers a general signal layer for every household-facing trade.
- **B2B already proved the model.** Signal-based prospecting tools became a large category in
  B2B sales. B2C local sellers, who spend heavily on leads, have no equivalent.
- **Institutions publish their demand outright.** Public buyers must ask for bids in the open.
  In December 2026 about 3,200 schools and libraries were inside their E-Rate bid window, each
  filing naming the buyer, a contact and the gear wanted. The data is free and public domain,
  yet it reaches vendors mostly through paid bid services or by hand.

## Product

The product is a property graph: every property signal from every source is joined to a parcel
and its owner, so any combination of signals becomes a list of households you can reach. Beside
it sits a second, simpler list: organizations that have published a request for bids.

### Signals in the product today

The catalog lives in `packages/shared/src/signals.ts` and `parcel-fields.ts`. The landing page,
the API and the worker all read it, so this table should be regenerated from there when it
changes.

| Family          | Signals                                                                                                                                                                         | Source                                                          | Status                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------- |
| Event: weather  | Hail, high wind, tornado, flood, hard freeze, red flag warnings                                                                                                                 | National Weather Service alerts (warning polygons)              | Live, synced every 5 minutes                               |
| Event: weather  | Hail by measured size, wind gusts and damage, tornadoes, as reported on the ground                                                                                              | SPC storm reports                                               | Live, synced every 15 minutes                              |
| Event: wildfire | Homes inside a mapped fire perimeter (wildfires of 10 acres or more; prescribed burns excluded)                                                                                 | NIFC wildfire perimeters (WFIGS)                                | Live, synced hourly                                        |
| Event: seismic  | Earthquake                                                                                                                                                                      | USGS earthquake feed                                            | Live, synced every 10 minutes                              |
| Event: open bid | A school or library is taking bids for internet service, Wi-Fi, switches, cabling or network maintenance                                                                        | USAC E-Rate FCC Form 470                                        | Live, synced every 6 hours                                 |
| Event: weather  | Radar hail size and swaths                                                                                                                                                      | NOAA MRMS (MESH)                                                | Planned                                                    |
| Event: property | Building permit issued, with the work classified (electrical, roofing, remodel, solar, HVAC, plumbing, pool and more) and scored by stated value                                | Austin and Chicago open data (Socrata)                          | Live, synced daily; about 2,500 permits in a 14-day window |
| Event: business | First business license issued at an address                                                                                                                                     | Chicago open data (Socrata)                                     | Live, synced daily; about 460 in a 30-day window           |
| Event: property | Home sold                                                                                                                                                                       | County recorder sales, Regrid                                   | Defined, no source yet                                     |
| Event: disaster | Federal disaster declarations by county                                                                                                                                         | OpenFEMA                                                        | In the catalog, planned                                    |
| Event: open bid | Federal contract opportunities                                                                                                                                                  | SAM.gov                                                         | In the catalog, planned                                    |
| Fit (13 fields) | Year built, lot size, living area, owner-occupied, days since sale, roof age, years since HVAC permit, sun hours, roof azimuth, electric rate, has solar, has pool, tree canopy | Regrid parcels, then NREL, Google Solar and imagery (see below) | Queryable; filled only by synthetic seed data until now    |

Plays can filter only on those 13 fit fields. The list is an allow-list enforced in the API,
which keeps protected traits out of targeting by construction.

The catalog now holds 11 event signals and 13 sources, 7 of them live. Each signal is marked as
pointing at a property or at an organization. Property signals have a footprint on the map and
feed plays; an open bid has no footprint, only the buyer's state and ZIP, and plays reject it.

**Permits and licenses are ingested but not yet reachable in the app.** They match households
through the parcel at the same address, and the only parcels in the database are synthetic ones
in Tulsa and Phoenix, so no play returns an Austin or Chicago permit today. They become leads
when real parcels for those cities are loaded; Austin's permits carry the county parcel id,
which is a firmer join than the 30-metre address match used now. A new business is also a
business, not a household: the play will return the property owner, and a business-facing list
(like open bids) is the better home for that signal.

Two cautions on the new property sources. A storm report is one point, so homes within 4 km
(2.5 km for a tornado) are treated as under the same storm; that radius is a starting value to
tune once radar hail swaths are in. A fire perimeter is an incident team's estimate of burned
area, not an evacuation zone or a damage map, and outreach into one needs the care described
under compliance.

### Signals to add

From the original plan; none of these is in the catalog yet.

| Signal family            | Examples                                                      | Public sources                                                | Who buys                           |
| ------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------- |
| Event: weather           | Utility outages                                               | Utility outage maps                                           | Generators, electricians           |
| Event: property          | New construction, code violations, 311 complaints             | City and county portals, 311 data                             | Trades, pest, cleaning             |
| Event: business and life | New business licenses, new owner-occupants                    | Secretary of State filings, license feeds, deeds              | Insurance, home services, signage  |
| Fit: physical            | Roof pitch, imagery-derived pools and canopy                  | USGS lidar, aerial imagery                                    | Solar, pool service, tree care     |
| Fit: home                | Heating fuel, years since last roof permit                    | Assessor records, permit history                              | HVAC, windows, insulation, roofing |
| Fit: area                | Climate and cooling demand, incentives, owner-occupancy rates | NOAA climate normals, EIA rates, DSIRE incentives, Census ACS | Solar, heat pumps, EV chargers     |

The full catalog of sources to build or buy, with access, freshness and prices, is the
[Data sources tab](https://claude.ai/artifact/RyJn9YJcE62wwsjwvS7TaM#cbd38bd1-c4c1) of the
original doc. Its build order (MRMS hail and NWS alerts, then Regrid parcels, then Socrata permits
and sales in two metros, then NREL and Google Solar, then imagery-based yard and pool signals)
still holds, with NWS done, SPC storm reports and NIFC perimeters built from that catalog, and
USGS earthquakes added ahead of it. E-Rate and SAM.gov are new: the catalog had no source that
names an organization as the buyer.

### Plays

A play is a recipe: fit filters that every household must pass, plus event filters where any one
firing is a match, over an area (up to 100 ZIP codes, or a map box up to about 140 miles a side).
Four templates ship today (`packages/shared/src/plays.ts`):

| Play                  | Pack    | What it matches                                                                                                                       |
| --------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Storm response        | Storm   | Roof 10 or more years old, and in the last 7 days: hail of 1 inch or more, wind of 65 mph or more, or a tornado warning               |
| Solar-ready owners    | Solar   | 1,400 or more usable sun hours a year, roof facing southeast through west, electric rate of 14¢/kWh or more, owner-occupied, no solar |
| Big yards, new owners | Outdoor | Lot of half an acre or more, sold in the last 60 days                                                                                 |
| Aging HVAC            | Home    | Built 2005 to 2012, no HVAC permit in 12 or more years                                                                                |

Custom plays (the play builder) are on Pro and Scale. The API runs them; the web app has no
builder screen yet.

**Scoring** is a v0 formula (`packages/shared/src/scoring.ts`), not a model. Fit filters are hard
gates. A household that passes starts at 40 points; each event adds up to its share of the other
60, scaled by severity and halving every 7 days. A play with no event filters scores every match 100. Each result lists the signals that fired, which is the "why this house" line the marketing
leans on.

**Openers.** `POST /api/v1/outreach/opener` asks Claude (`claude-opus-5-5`) for the first lines
of a postcard, email, door-knock script or call, given the trade, the channel and the signals
that fired. The prompt forbids invented damage, fear tactics, false affiliation and any mention
of protected traits; a declined request returns an error instead of text. It needs a signed-in
user and is limited to 10 a minute per user and 300 a day per workspace. The Explorer doesn't
call it yet; the landing page shows example openers, labeled as examples.

**What a seller should see each morning (target, not built):** new households matching their
saved plays on a map and ranked list, with owner name, phone and email (when matched), DNC flag,
score, the signals that fired, and an opener that cites them.

### Open bids

`/bids` on the website and `GET /api/v1/bids` list requests that are still open, soonest
deadline first, filtered by state, by what the buyer wants and by buyer name.

- **Source.** USAC publishes every E-Rate FCC Form 470 as public-domain open data. The dataset
  has one row per service requested; the adapter groups rows into one request per application
  and keeps certified forms whose 28-day window has not closed.
- **What a request shows.** The district or library, its type, city and state; how many sites it
  covers; each line it wants (for example 76 wireless access points, "Aruba or equivalent"); the
  date the window closes; links to the filing and the RFP on USAC's site.
- **Contacts.** The filing names a contact with an email and phone. The list is public; the
  contact shows once the visitor has a free account, which is the sign-up hook. No credit is
  spent, because the contact is already public and costs us nothing.
- **Limits.** The same row caps as a play: 25 requests signed out and on Free, 250 on Starter,
  1,000 on Pro.
- **Not built.** Saved filters, alerts when a matching request is posted, awards (Form 471 shows
  who won and at what price, which would make a vendor win-rate signal), and any outreach
  tooling. Openers stay household-only.

The model takes any published request: a new source needs an adapter that fills the shared
`BidRequestPayload` shape, and SAM.gov is in the catalog as the next one.

### Coverage of the "public data for local services" recipe

The second example behind this expansion was a widely shared outline of this product: four
event-to-trade pairs and a six-step build. Where each stands:

| Their recipe                                                   | In Frontrunner                                                                                                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hailstorms for roofers and window installers                   | Live from NWS warnings and SPC ground reports. Window installers were added to the hail signal's trades                                                         |
| Renovation permits for electricians and contractors            | Live for Austin and Chicago, classified by work type. Electricians and remodeling contractors added as trades. Not reachable in a play until parcels are loaded |
| New business licenses for cleaners and signage                 | Live for Chicago, first licenses only. Commercial cleaning and signage added as trades. Same parcel caveat, and it needs a business-facing list                 |
| Property sales for movers and landscapers                      | The signal and the "Big yards, new owners" play exist; there is no sales source yet                                                                             |
| 1. NWS for storms and severe weather reports                   | Built (NWS alerts, SPC reports), on Temporal schedules, not Python                                                                                              |
| 2. ArcGIS and Socrata for permits, licenses and sales          | Socrata built as one adapter where a city is a config entry; ArcGIS used for wildfire perimeters only; county sales not built                                   |
| 3. Regrid and PostGIS to match events to properties and owners | PostGIS matching built; Regrid not bought, parcels are synthetic                                                                                                |
| 4. BatchData to skip trace homeowners and enrich businesses    | Not built                                                                                                                                                       |
| 5. Postgres and cron to detect, deduplicate and score          | Built: idempotent upserts keyed on source and record, v0 scoring                                                                                                |
| 6. An LLM to classify records and write outreach angles        | Openers built. Records are classified by keyword rules today; a model is the next step for free-text permit descriptions                                        |

The gap the table makes plain is the same one as before: steps 3 and 4. Every signal source
added from here is worth less than loading real parcels for one metro.

### Accounts and workspaces

Sign-in is WorkOS AuthKit (email and password, magic link, Google). A workspace is the tenant:
owner, admin and member roles, email invitations, and automatic joining for a claimed company
email domain. A new user with no workspace gets a personal one on Free. Details in
[accounts-and-billing.md](accounts-and-billing.md).

### Product status

The original build order, with where each item stands in the code.

| #   | Feature                                                                  | Status                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Property graph: parcels plus the first sources, refreshed on schedules   | Partly. Postgres + PostGIS schema, Temporal ingestion with provenance and run monitoring; NWS, SPC, NIFC, USGS, city permits and licenses, and USAC live. Parcels are 500 synthetic rows around Tulsa and Phoenix; no Regrid import |
| 2   | Signal Explorer map and template plays per trade                         | Built. Public, no signup, owners blurred on the server, 25 rows signed out. The landing page deep-links with play and ZIP filled in                                                                                                 |
| 3   | Owner lookup, scoring, unlock and CRM export                             | Scoring v0 only. No skip tracing, unlocks, credit spending or export. A credit balance column exists and nothing draws on it                                                                                                        |
| 4   | Outreach: postcards, email, call lists with DNC scrub, door-knock routes | AI openers only (API). The contact-policy rule (`canContact`) and a suppressions table exist; no DNC data, no sending, no routes                                                                                                    |
| 5   | Play builder and a growing source catalog                                | Custom plays run through the API for Pro and Scale; no builder UI. Tables for saved plays and matches exist, with no API or alert workflow                                                                                          |
| 6   | Won-deal feedback so scores learn per trade                              | Not started                                                                                                                                                                                                                         |
| n/a | Open bids                                                                | Built: E-Rate Form 470 ingestion, a public filtered list, contacts for signed-in users. No alerts, saved filters or award data                                                                                                      |
| n/a | Accounts, workspaces and billing                                         | Built: WorkOS sign-in, roles, invitations, domain auto-join, Stripe Checkout, plan changes, customer portal and webhook                                                                                                             |
| n/a | Infrastructure and security                                              | Terraform for Google Cloud (GKE Autopilot, Cloud SQL, Memorystore), Kubernetes manifests and CI are written; nothing is deployed. A security review in December 2026 fixed 11 findings                                              |

## Ideal customer and launch verticals

The platform is horizontal, but launch with three template "play packs" so every new user lands
on something that works for their trade on day one.

**Who it is for:** owner-operated B2C sellers with a ticket above about $2,000 who already do
outbound (door-knocking, mail, calls). With open bids, a second buyer: IT, network and telecom
sellers who answer public requests from schools and libraries.

| Launch pack | Trades in the product                | Key signals                                                | Why first                                                                          |
| ----------- | ------------------------------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Storm       | Roofing and exteriors; restoration   | Hail and wind paths, roof age                              | Proven spend on storm tools; urgent, event-driven                                  |
| Solar       | Solar and batteries                  | Sun exposure, roof orientation, electric rates, incentives | High ticket, door-to-door culture, rich fit data                                   |
| Outdoor     | Landscaping, tree care, pool service | Lot size, tree canopy, pools, recent sales                 | Large market of small operators; strong seasonal need                              |
| Public bids | IT, networking and telecom           | Open bid requests (E-Rate Form 470)                        | The data is complete, free and already live; the buyer has a deadline and a budget |

**Public bids is a different business from the other three packs, and the plan should treat
it as a test.** The buyer is an institution, the sale is a formal bid, the seller is an
integrator or carrier, and the season is fixed (requests cluster from autumn until the
application window closes in early spring). It costs little to run because the data needs no
parcels, owners or skip tracing. It also pulls positioning away from "businesses that sell to
households" and toward bid-notification services that already cover E-Rate. Keep it if it
brings sign-ups that convert; don't let it reorder the household roadmap.

**Second wave (trades already defined, no pack yet):** HVAC and heat pumps (one template play,
Aging HVAC, already ships), windows and insulation, foundation repair, pest control and home
security, movers, insurance agents.

**Named in the original plan but not in the product's trade list:** real-estate agents,
plumbing, cleaning, signage and EV-charger installers. Add them to `TRADES` when there is a play
for them. Real-estate and insurance plays need the extra care described under compliance.

**Not yet:** large franchises and national brands. They need custom data contracts and sales-led
deals; serve them once self-serve proves data quality.

## Competitive landscape

Each competitor owns one signal or one buyer; nobody owns a general signal layer for
household-facing sellers. Prices are as published in November 2026.

| Player                                                                                                                                               | What it does                                                                            | Published price                                                                                                     | Gap we exploit                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [HailTrace](https://hookagency.com/blog/hail-trackers-for-roofing/)                                                                                  | Hail maps, storm history, CRM                                                           | From about $94/mo ([source](https://askwonder.com/research/roofing-software-us-ccyihftq3))                          | One signal, one trade                                                               |
| [Interactive Hail Maps](https://www.interactivehailmaps.com)                                                                                         | Hail maps, alerts, address monitoring                                                   | $999–$1,999/yr ([source](https://acculynx.com/making-hail-apps-work-better-for-insurance-restoration-contractors/)) | One signal; no owner contacts                                                       |
| [HailMate](https://www.getapp.com/all-software/a/hailmate/)                                                                                          | Hail tool with free plan                                                                | $39–$149/mo                                                                                                         | One signal                                                                          |
| [PropStream](https://batchdata.io/?p=20943)                                                                                                          | Property data and skip tracing                                                          | $99/mo + about $0.12/record                                                                                         | Built for investors, not service sellers                                            |
| [BatchData](https://batchdata.io/blog/skip-tracing-cost-benchmarks)                                                                                  | Property and contact data API                                                           | Usage-based                                                                                                         | A supplier, not a seller-facing workflow                                            |
| Permit-lead scrapers on [Apify](https://apify.com/oldbie/construction-permit-leads) and [Permit Ledger](https://www.producthunt.com/p/permit-ledger) | Permit records as files                                                                 | $3–$50 per 1,000 records                                                                                            | Few metros, no contacts, no plays                                                   |
| Shared-lead marketplaces                                                                                                                             | Inbound leads resold to several sellers                                                 | Pay per lead                                                                                                        | Late and non-exclusive                                                              |
| [Mercator.ai](https://www.mercator.ai/)                                                                                                              | Early private construction projects, owners, contacts, AI assistant, CRM push           | $500/mo per metro for 3 months, then $1,000/mo                                                                      | Construction only; sells to general contractors; sales-assisted                     |
| [Mireye](https://www.mireye.com/)                                                                                                                    | API and MCP with 600+ facts on any US parcel, 50M+ permits tied to properties, AI agent | Pay per use: $0.02 per property, $0.012 per permit; plans $49 and $199/mo                                           | Built for developers and AI agents, not contractors; no outreach, scoring or alerts |

Defensibility comes from the property graph (every new source makes every play better), won-deal
feedback by trade, and a community library of plays that new users fork. None of the three exists
yet beyond the graph's schema, so today the lead is speed, not a moat.

### Closest model: Mercator.ai

[Mercator](https://www.mercator.ai/) proves this business in one vertical: it finds private
commercial construction projects 12 to 18 months early, before a general contractor is chosen,
and sells that head start to contractors' business-development teams.

- **Pitch:** public bid boards show about 20% of construction spend; Mercator targets the other
  80%, private work that never reaches a bid list.
- **Signals:** land acquisition (1 to 10 years out), entitlement and rezoning (12 to 18 months),
  design (3 to 12 months), then permitting, where everyone else first sees the job. Sources are
  government records, permit applications and land transactions
  ([FAQ](https://www.mercator.ai/case-studies)).
- **Product:** daily alerts that match what and where you build, call and email scripts on every
  project, company and contact profiles, an AI assistant called Scout, CRM push to HubSpot,
  Salesforce, Pipedrive and Zoho, and an MCP connector for Claude and ChatGPT.
- **Pricing:** one metro at $500/month for three months, then $1,000/month, unlimited users;
  statewide and enterprise plans are custom, on annual contracts.
- **Coverage:** Texas (Austin, Dallas/Fort Worth, Houston, San Antonio), five Florida regions,
  and Indianapolis.
- **Marketing:** sales-assisted, backed by an SEO engine of
  [335 articles](https://www.mercator.ai/articles), mostly city-by-topic pages, plus case studies
  such as a $3.2M retail project taken from first call to pricing in six weeks.
- **Company:** based in Calgary, founded in 2020 by Chloe Smith (CEO) and Hogan Lee (COO); about
  $4.5M raised, including a $3.75M USD seed co-led by Freestyle Ventures and Builders VC
  ([BetaKit](https://betakit.com/mercator-ai-raises-5-1-million-cad-as-it-develops-early-project-detection-tool-for-construction)).

**What we borrow:** the stage timeline that shows how much earlier we see demand, a daily alert
inbox, scripts on every lead, an AI assistant with MCP access, city-by-signal SEO pages, and the
"one won job pays for a year" ROI line (already the pricing headline on the landing page).

|                   | Mercator                                   | Frontrunner                                               |
| ----------------- | ------------------------------------------ | --------------------------------------------------------- |
| Buyer             | BD teams at general contractors            | Owner-operated sellers to homeowners and small businesses |
| What is found     | Commercial construction projects           | Households with a need                                    |
| Deal size per win | Millions                                   | $2,000 to $50,000                                         |
| Price             | About $12,000 a year per metro             | $99 to $299 a month                                       |
| Motion            | Sales-assisted, annual contracts for scale | Self-serve, free tier, product-led                        |
| Market            | A few thousand contractors                 | Hundreds of thousands of local sellers                    |

### Data-layer rival and possible supplier: Mireye

[Mireye](https://www.mireye.com/) is building the property graph we plan to build, but sells it
as raw data to developers and AI agents rather than as leads to sellers. That makes it both a
threat (it could add a contractor app) and a shortcut (we could buy from it instead of building
parts of the graph).

- **What it is:** one API and MCP server that returns 600+ sourced facts about any US place, from
  100+ sources, across 160M+ parcels with owners. Data spans permits, power grid, hazards,
  terrain, water, buildings, broadband, demographics, environment, and parcels and owners.
- **Permits product:** 50M+ permits from about 20,000 permit offices, each tied to its parcel and
  owner, searchable in plain words ("roof permits near me in the last 2 years"). Every answer is
  labeled complete, partial or not collected, so a zero never pretends to mean "none." Its own
  page pitches roofing, solar and HVAC lead lists, and claims a roofing company runs its lead
  list on it ([Permits](https://www.mireye.com/products/permits)).
- **Other tools:** Search across all parcels by description, Enrich an address with every fact,
  Proximity for drive times, a free Agent, and free requests for new data or new areas.
- **Pricing:** pay per use with $10 free and no card; Enrich $0.02 per property, permits $0.012
  each, Search $0.20 per page of 100. Build ($49/mo) and Growth ($199/mo) plans return the fee as
  usage credit at 10% and 25% lower rates ([pricing](https://www.mireye.com/pricing)).
- **Second business:** a done-for-you service for teams buying land and buildings (powered land
  for data centers, commercial real estate), where Mireye's own team finds sites and reaches
  owners.
- **Company:** San Francisco Bay Area, Y Combinator-backed, founded by Ansh Chokshi (CEO) with
  two founding engineers. Logos on the site include First American and AirGarage, plus Solar
  Marketing Corp, a solar-sales lead seller ([about](https://www.mireye.com/about)).
- **Its own competitor framing:** Mireye compares itself with Shovels ($599/month for 25,000
  records, 202M+ permits) and Construction Monitor, undercutting both on per-permit price.

**What it means for us:**

1. **Build-versus-buy is still open.** At $0.012 per permit and $0.02 per enriched property,
   Mireye may be cheaper than building permit scrapers and parcel joins ourselves for the first
   year. The code assumes Regrid for parcels and Socrata for permits (both in the source catalog,
   neither built), so a Mireye test costs nothing to try first: a source adapter is one file plus
   a catalog entry. Keep our own ingesters for weather, solar fit and other signals it doesn't
   score.
2. **Our moat moves up the stack.** If raw property facts become a cheap API, the defensible
   parts are the seller workflow: plays per trade, scoring trained on won jobs, compliant
   outreach, territory locks and the contractor brand.
3. **Watch the lead-list pitch.** Mireye already markets roofing and solar lead lists. If it
   ships a contractor-facing app, it competes head-on with a data cost advantage.

|               | Mireye                                                  | Frontrunner                                                           |
| ------------- | ------------------------------------------------------- | --------------------------------------------------------------------- |
| Buyer         | Developers, AI builders, land and real-estate investors | Owner-operated contractors and local sellers                          |
| What it sells | Facts about places, per call                            | Ready-to-work households and outreach                                 |
| Interface     | API, MCP, agent chat                                    | Web app: map and ranked list today; alerts and outreach tools planned |
| Signals       | Static facts plus permits                               | Events (storms, sales, permits) and fit scoring per trade             |
| Price         | Fractions of a cent to cents per record                 | $99 to $299 a month                                                   |

## PLG motion

The free product shows where the demand is; the paid product tells you who it is and helps you
reach them. Value is visible before signup, so the product does the selling.

**Aha moment (under 60 seconds, no signup): built.** On the landing page, pick a trade and type
a ZIP code; the Explorer opens with the play already run: a count, a map with storm footprints,
and the top 25 households with scores and the signals that fired. Owner names are blurred on the
server. Drawing an area on the map isn't built; the API accepts a map box, the page takes ZIP
codes. The count line the plan wants ("2,140 owner-occupied homes in your zips score high for
solar; 312 took hail last month") is a plain total today.

For open bids the aha is shorter still: open `/bids`, pick a state and what you sell, and see
real, named buyers with deadlines. Nothing is blurred except the contact, which a free account
shows.

**Activation (day one): sign-up is built, the rest isn't.** Create an account, save a play for
the one ZIP the Free plan includes, unlock 10 free contacts, and send one outreach. An account
that has sent outreach is activated.

**Conversion triggers:** event signals create urgency ("Hail just hit 74012"; "38 big-lot homes
sold this week"), fit signals create volume (a ranked list bigger than the free tier shows). Free
accounts get alerts 48 hours late and see 25 rows per play. The 25-row cap is enforced; the alert
delay is defined in the plan limits and waits for alerts to exist.

**Growth loops (none built yet):**

1. **Programmatic SEO.** Public pages for every city × signal on getfrontrunner.ai ("Best
   neighborhoods for solar in Phoenix", "Homes sold in Austin this week", "Hail in Tulsa, May
   8"). Each page ends in a live play; the Explorer's `?play=…&zip=…` link is the hook for that.
2. **Play gallery.** Users publish plays that work for them; others fork them. Each play page is
   shareable and indexable, like templates in Notion or Zapier.
3. **Homeowner reports.** Outreach links to a branded report about the home ("Your solar
   potential", "Your storm exposure", "Your yard"). Homeowners share them; sellers who see one
   ask where it came from.
4. **Cross-trade handoffs.** A roofer who won a job passes gutters to another seller on the
   platform for a referral fee, inviting a new account.
5. **Source requests.** Users vote on the next data source; when it ships, everyone who voted is
   pulled back in. The public data sources page, which shows what is live and when it last
   synced, is the natural home for the vote.

**Expansion revenue:** more areas, more credits, premium signals (imagery-derived pools and
canopy), seats, API access, and exclusive territory locks per trade per zip.

**Where humans help (product-led sales):** when an account fills its fifth seat, passes 20 zips
or asks for the API, a rep offers Scale: territory locks and custom sources. Scale is already
sold by a person in the billing code (no self-serve checkout). Hire the first rep only when these
signals outrun the founders.

The channel plan, funnel targets and launch phases are in
[plg-marketing-plan.md](plg-marketing-plan.md).

## Pricing and packaging

Price on areas and credits, so one model fits a solar installer, a lawn crew and an insurance
agent alike. One credit unlocks one household's contacts; premium signals and mail are meant to
draw credits too. Plans are defined once in `packages/shared/src/billing.ts`, which the pricing
page and the API both read.

| Plan    | Price        | Areas   | Credits / mo | Seats  | Rows per play | Plays               | Includes                                                      |
| ------- | ------------ | ------- | ------------ | ------ | ------------- | ------------------- | ------------------------------------------------------------- |
| Free    | $0           | 1 zip   | 10           | 1      | 25            | Templates only      | Explorer, alerts 48 hours late                                |
| Starter | $99/mo       | 5 zips  | 300          | 2      | 250           | Templates           | Real-time alerts, CSV and CRM export, DNC-scrubbed call lists |
| Pro     | $299/mo      | 25 zips | 1,200        | 5      | 1,000         | Custom play builder | Outreach automation, premium signals, scoring                 |
| Scale   | from $799/mo | Custom  | Custom       | Custom | 5,000         | Custom + API        | Territory locks, custom sources, rep support                  |

- **Seats and rows per play** were not in the original plan (except 5 seats on Pro). The values
  above are the code's placeholders; tune them with pilot customers.
- **Enforced today:** seats, rows per play, and custom plays as a Pro and Scale feature. **Not
  enforced yet:** ZIP limits, credits and the alert delay, because the features that use them
  don't exist. The pricing page lists every "Includes" item, so most of what a paying customer
  would be buying is not built. Don't take payment until unlocks and alerts ship.
- **Open bids** use the rows-per-play caps and spend no credits. Whether bid access is worth a
  plan of its own (a seller who only wants E-Rate requests gets little else from Starter today)
  is an open pricing question.
- **Billing:** Starter and Pro are bought through Stripe Checkout and changed in place with
  proration; Scale is set up by hand in Stripe. A lapsed subscription drops the workspace to
  Free and keeps its members.

**Add-ons (planned, not sold in the app):** extra credits at about $0.25 each; postcards at cost
plus about 30%. Annual plans get two months free, sold in each trade's off-season.

## Go-to-market launch plan

Launch three play packs in the Sun Belt and hail belt, then open the platform to every trade once
the data proves it wins deals.

| Phase                | When           | What                                                                                                                                          | Gate to the next phase                |
| -------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1. Three play packs  | Months 0 to 6  | Storm, solar and outdoor in two launch states; an SEO page per city and signal; founder-led selling in trade groups; the free Signal Explorer | 100 paying accounts, 8% free-to-paid  |
| 2. Open the platform | Months 6 to 12 | Custom play builder; 50+ sources in 10 states; HVAC, movers and insurance; community play gallery; CRM integrations                           | 1,000 paying accounts, NRR above 100% |
| 3. Scale             | Year 2         | National coverage; API and data partners; territory locks; first sales reps; supplier partnerships                                            |                                       |

Each phase starts only when the gate before it is met; missing a gate means fixing data or
scoring, not adding more sources.

**Launch states are not settled.** The original plan said Texas and Arizona. The development
seed and the marketing examples use Tulsa, Oklahoma (hail) and Phoenix, Arizona (solar). Pick the
hail-belt state before buying parcel data, since Regrid is priced by county and state.

## Unit economics and metrics

Contact data is cheap at volume, so a Starter account costs a few dollars to serve. BatchData's
API pricing runs about $0.03 per matched record at 100,000 records a month and falls to $0.01 at
3 million ([source](https://batchdata.io/blog/skip-tracing-cost-benchmarks)). A Starter user
unlocking all 300 credits costs about $9 in skip tracing against $99 of revenue. Parcels,
imagery-derived signals, hosting and LLM calls are the other variable costs; hold them under 15%
of revenue. Most public sources are free to use, so the cost is engineering, not licenses.

Cost lines the code has now made concrete (no figures yet; price them before setting the
gross-margin target in stone):

- **Model calls.** Openers use `claude-opus-5-5`, capped at 300 a day per workspace. That cap is
  an abuse limit, not a budget: a workspace at the cap every day would cost far more than a
  Starter plan earns. Tie openers to credits or to unlocked households, and test a smaller model
  for this short, templated task.
- **Fixed platform costs.** Google Cloud (GKE Autopilot, Cloud SQL, Memorystore, load balancer),
  Temporal Cloud, WorkOS, Stripe fees, and Google Maps (map loads and geocoding, which is
  signed-in only and cached 30 days). These exist before the first customer.
- **Free-tier exposure.** Every new workspace starts with 10 credits and a user can create many
  workspaces. Once credits buy skip traces, grant free credits once per user.

| Metric                | Definition                              | Year-one target |
| --------------------- | --------------------------------------- | --------------- |
| Visitor to play run   | Ran a free play                         | 25%             |
| Play run to signup    | Created an account                      | 15%             |
| Signup to activated   | Sent first outreach within 7 days       | 40%             |
| Free to paid          | Paid within 60 days                     | 8%              |
| Net revenue retention | 12-month revenue from a cohort vs start | over 100%       |
| Gross margin          | After data, hosting, LLM                | over 75%        |
| Payback               | CAC over monthly gross profit           | under 3 months  |

The targets are assumptions to test, not benchmarks. The number to watch weekly is **deals won
per 100 households contacted, by trade and play**; it shows which signals truly predict demand.
No product analytics are instrumented yet, so none of these can be measured today; the event list
is in the marketing plan.

## Data, compliance and risks

A horizontal B2C data platform carries more legal weight than a single-trade tool: outreach
rules, data-broker laws and fair-housing rules all apply. Build guardrails into the product, and
have counsel review before launch. This is not legal advice.

| Risk                                | What it means                                                                                                                                                                                                      | Mitigation                                                                                                                                | In the code today                                                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TCPA and texting                    | Marketing texts and autodialed calls to cell phones generally need prior written consent                                                                                                                           | No bulk texting or autodialer at launch; manual call lists only                                                                           | Channels are mail, door-knock, email and call; there is no SMS or dialer channel                                               |
| Do Not Call                         | Cold calls to numbers on national and state DNC lists carry per-call fines                                                                                                                                         | Scrub every number, hide DNC numbers by default, log scrubs                                                                               | The rule exists (`canContact` blocks DNC and litigator numbers for calls); no DNC data source or scrub log yet                 |
| Data-broker and privacy laws        | Several states require data brokers to register and honor opt-outs                                                                                                                                                 | Register where required; public opt-out page; suppression list                                                                            | Suppressions table and an opt-out that blocks every channel; no public opt-out page, no registrations                          |
| Fair housing and lending            | Targeting by protected traits, or using data for credit or insurance eligibility, is restricted                                                                                                                    | Block demographic targeting on protected classes; no eligibility use; restrict finance and insurance plays                                | Plays filter only on 13 allow-listed property fields; the opener prompt bans protected traits. No rule yet for insurance plays |
| Trade-specific rules                | Storm-solicitation laws, solar sales disclosure rules                                                                                                                                                              | Rules per state and trade inside outreach templates                                                                                       | Not built                                                                                                                      |
| Data licensing                      | Parcel, permit and imagery sources have redistribution terms                                                                                                                                                       | Read each license; sell derived signals, not raw datasets                                                                                 | Attribution text on every source; provenance (source URL, record id, fetch time) on every ingested row                         |
| Coverage gaps                       | Many counties publish only PDFs or portals                                                                                                                                                                         | Start where APIs exist; show coverage honestly on the map                                                                                 | Public data sources page with live sync status. NWS alerts issued by zone with no polygon are skipped for now                  |
| Saturation                          | Several sellers working the same street                                                                                                                                                                            | Territory locks, speed, better scoring, better first message                                                                              | Not built; territory locks are a Scale feature in name only                                                                    |
| Synthetic data on a public page     | The Explorer would show made-up parcels and owners if deployed as is                                                                                                                                               | Load licensed parcels before any public deploy, or label seeded areas as samples                                                          | Seed owners are named "Sample Owner"; the landing page labels its examples                                                     |
| Contacts in public filings          | A Form 470 names a person at a school or library, with email and phone. Emailing them is commercial email under CAN-SPAM, and republishing their details is still handling personal data                           | Show contacts to signed-in users only; link to the filing; honor removal requests; no bulk-email tool                                     | Contacts are stripped from the API for signed-out callers; provenance kept; suppressions don't yet cover bid contacts          |
| Program bidding rules               | E-Rate requires fair and open competitive bidding. Vendors can't help write a request or act as its contact, gifts to applicants are tightly limited, and a vendor needs a USAC service provider number to be paid | State the rules beside the list; never offer to draft requests or contact buyers on a seller's behalf; have counsel confirm the specifics | A note under the list points sellers to the program rules; nothing more                                                        |
| Outreach after a wildfire           | Homes inside a fire perimeter belong to people in a crisis, and several states restrict solicitation after a declared disaster                                                                                     | Hold wildfire plays back from templates; require the state rules step before any outreach; no openers that reference loss                 | The signal is ingested and shown on the map; no template play uses it                                                          |
| Names in permit and license records | City datasets name applicants, contractors and sole proprietors                                                                                                                                                    | Keep the address and the work, not the people; owners come from the parcel source under its license                                       | Adapters drop applicant, contractor and licensee legal names; tests assert it                                                  |

Direct mail and door-knocking are the safest outreach channels, and they are the default in the
product (`DEFAULT_CHANNELS`). Insurance agents are a trade in the product and a signal audience
for hail, flood and home sales; decide with counsel what an insurance play may and may not use
before shipping one.

## Build roadmap

The original 90-day plan, restated from where the code stands. The order follows the dependency
chain: nothing can be sold until there are real owners to unlock.

1. **Real parcels.** Import parcels and owners for the two launch states (Regrid, or Mireye if
   the test favors it), replacing the synthetic seed. Assessor attributes fill year built, lot
   size and living area.
2. **The storm pack's missing data.** NOAA MRMS hail size and SPC storm reports; resolve
   zone-only NWS alerts to shapes. Roof age needs permit history or a paid source.
3. **Property events and solar fit.** Permits are live for Austin and Chicago; add the launch
   metros (a config entry each where the city is on Socrata), recorder sales, NREL and Google
   Solar for sun hours and roof azimuth, EIA for electric rates.
4. **Paid unlocks.** Skip trace on unlock, DNC and litigator scrub, credit spending and monthly
   grants, ZIP limits, CSV and CRM export. This is the first point at which charging is honest.
5. **Saved plays and alerts.** A workflow that matches saved plays as events arrive, real-time
   alerts on paid plans and 48 hours late on Free.
6. **Outreach.** Openers in the Explorer, a postcard API, homeowner report pages, door-knock
   routes, the public opt-out page.
7. **Open it up.** Play builder screen, SEO pages per city × signal, won-deal tagging, first
   scoring model per trade, two new sources chosen by user votes.

Open bids sit beside this chain, not in it, because they need none of the parcel work. In
order of value: alerts for a saved filter (the daily reason to come back), E-Rate awards from
Form 471 (who won, at what price), SAM.gov as a second source, then state and local bid portals.
Do the first only after the list shows sign-ups.

Product analytics and a first deploy to staging belong alongside step 1; neither exists.

**Before launch:** interview 10 sellers in each launch vertical, run a concierge version (pull
lists by hand for 5 paying customers per vertical), and see which vertical converts best. Lead
the launch with that one. The original plan put this before any code; the foundation is built,
so it now gates steps 2 and 3: build the winning vertical's data first.

## Open decisions

- Launch states: Texas or Oklahoma alongside Arizona.
- Parcel and permit backbone: Regrid plus our own scrapers, or Mireye.
- Lead vertical, from the concierge pilot.
- Seats and rows per play for each plan (placeholders today).
- How openers are metered, and which model writes them.
- What an insurance play may use.
- Whether public bids stay: a pack inside Frontrunner, a separate plan, or dropped if it
  doesn't convert.
- Which metro gets real parcels first. Permit and license data now exists for Austin and
  Chicago, neither of which is a seeded metro; that argues for Texas over Oklahoma.

## What changed in this review

Changes made because the code disagreed with the November plan.

| Topic              | November plan                                                             | Now, per the code                                                                                     |
| ------------------ | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Hosts              | App at app.getfrontrunner.ai, API at api.getfrontrunner.ai                | One host; API under `/api/v1`; `www` and `staging` subdomains                                         |
| Tagline            | "Be first to every customer who needs you"                                | "Know which homes need you before they start looking" (was an alternative)                            |
| AI                 | Claude scores households, writes outreach and answers territory questions | Claude writes openers only; scoring is a formula; no question answering                               |
| Data scale         | "Hundreds of public datasets"                                             | Two live sources, five more in the catalog                                                            |
| Signals            | Six families including business filings, code violations, incentives      | 9 event signals and 13 fit fields; tornado, earthquake and wildfire added; the rest moved to "to add" |
| Storm play         | Hail of 1.5 inches or more                                                | Hail of 1 inch or more, wind of 65 mph or more, or a tornado warning; roof 10+ years                  |
| Solar play         | "No solar permit"                                                         | "No solar" (a yes/no parcel field)                                                                    |
| Aging HVAC play    | Included high cooling demand                                              | No climate filter; no such field exists                                                               |
| Trades             | Included real-estate agents, plumbing, cleaning, signage, EV chargers     | 12 trades; those five aren't among them; foundation repair is                                         |
| Free plan area     | "Save a play for up to 3 zips" in one place, 1 zip in another             | 1 ZIP                                                                                                 |
| Aha moment         | "Draw or type an area"                                                    | Type ZIP codes; drawing isn't built                                                                   |
| Pricing table      | No seats (except Pro) or row limits above Free                            | Seats 1 / 2 / 5 / custom; rows 25 / 250 / 1,000 / 5,000                                               |
| Scale plan         | A rep "offers" locks at usage thresholds                                  | Scale has no self-serve checkout at all                                                               |
| Interface          | Map, daily alerts, mobile app, outreach tools                             | Web app with map and list; no mobile app, alerts or outreach tools                                    |
| Launch states      | Texas and Arizona                                                         | Unsettled; seed and examples use Oklahoma and Arizona                                                 |
| Roadmap            | Weeks 1–12 from zero, interviews "before writing code"                    | Restated from the current build; interviews now gate which data gets built first                      |
| Go-to-market chart | A diagram                                                                 | The same content as a table                                                                           |

**Added on 19 December (source expansion):** SPC storm reports, NIFC wildfire perimeters, city
permits (Austin, Chicago), new business licenses (Chicago) and E-Rate Form 470 as live sources;
OpenFEMA, SAM.gov and NREL as planned catalog entries; the open bid and new business license
signals; the `/bids` page and API; five trades (electricians, remodeling contractors,
commercial cleaning, signage, and IT, networking and telecom: 17 now); three risk rows; the
public-bids pack and the caution about it. The table above describes the 18 December review and
is left as written: its "two live sources", "9 event signals" and "12 trades" are now seven,
eleven and seventeen.

Added on 18 December: product status, accounts and workspaces, scoring and opener details, cost lines from the
running stack, a code column in the risk table, the synthetic-data risk, and open decisions.

Unchanged and not re-verified: the problem statement, competitor research (HailTrace, Interactive
Hail Maps, HailMate, PropStream, BatchData, Mercator, Mireye), skip-tracing prices, funnel
targets and the year-one goal.

## Sources

- [AccuLynx: hail apps for roofers](https://acculynx.com/making-hail-apps-work-better-for-insurance-restoration-contractors/)
- [Interactive Hail Maps](https://www.interactivehailmaps.com)
- [Hook Agency: hail trackers for roofing](https://hookagency.com/blog/hail-trackers-for-roofing/)
- [Roofing software pricing research](https://askwonder.com/research/roofing-software-us-ccyihftq3)
- [HailMate pricing on GetApp](https://www.getapp.com/all-software/a/hailmate/)
- [Hail Drive pricing](https://haildrive.com/pricing)
- [BatchData: skip tracing cost benchmarks](https://batchdata.io/blog/skip-tracing-cost-benchmarks)
- [BatchData: skip tracing services rankings](https://batchdata.io/?p=20943)
- [Apify: construction permit leads](https://apify.com/oldbie/construction-permit-leads)
- [Permit Ledger on Product Hunt](https://www.producthunt.com/p/permit-ledger)
- [Mercator.ai](https://www.mercator.ai/), [Mireye](https://www.mireye.com/)
- [USAC Open Data: E-Rate FCC Form 470](https://opendata.usac.org/resource/jt8s-3q52)
- [City of Austin issued construction permits](https://data.austintexas.gov/resource/3syk-w9eu), [City of Chicago building permits](https://data.cityofchicago.org/resource/ydr8-5enu) and [business licenses](https://data.cityofchicago.org/resource/r5kz-chrr)
- [SPC storm reports](https://www.spc.noaa.gov/climo/reports/)
- [NIFC current wildfire perimeters](https://data-nifc.opendata.arcgis.com/datasets/nifc::wfigs-current-interagency-fire-perimeters)
