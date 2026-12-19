# Frontrunner PLG and marketing plan

How Frontrunner AI gets its first 1,000 paying accounts without a sales team: the product shows
a seller real demand in their own area before they sign up, and every marketing channel exists to
get them to that moment.

This plan builds on the [business plan](https://claude.ai/artifact/RyJn9YJcE62wwsjwvS7TaM), the
product in this repository (Signal Explorer, template plays, AI openers) and the guardrails in
[compliance.md](compliance.md). Targets are assumptions to test, not benchmarks.

Status: draft, December 2026.

## 1. Goals

| Horizon        | Goal                                                                                  |
| -------------- | ------------------------------------------------------------------------------------- |
| Before launch  | 30 sellers interviewed, 15 paying concierge customers, one lead vertical chosen       |
| Launch to 90 d | 3,000 free accounts, 150 paying, one public case study per launch pack                |
| Year one       | 1,000 paying accounts at about $175 average monthly revenue (about $2.1M ARR)         |
| Always         | Deals won per 100 households contacted, by trade and play, trending up week over week |

The last line is the north-star check on everything else: if sellers don't win jobs from the
households we surface, no amount of marketing will hold retention.

## 2. Who we market to

**Primary buyer:** the owner or sales manager of an owner-operated B2C seller with tickets above
about $2,000 who already does outbound (door-knocking, mail, calls). They are busy, on their
phone, skeptical of "lead" products, and decide fast when they see their own streets.

| Launch pack | First trades                         | Their pain today                                       | The message that lands                                                |
| ----------- | ------------------------------------ | ------------------------------------------------------ | --------------------------------------------------------------------- |
| Storm       | Roofing, restoration                 | Every roofer in town sees the same hail map            | "Know which roofs took hail and are old enough to replace, by owner." |
| Solar       | Solar and battery sales orgs         | Reps knock blind; purchased leads are shared and stale | "Knock only on doors with good sun, high bills and no solar yet."     |
| Outdoor     | Landscaping, tree care, pool service | Growth depends on referrals and yard signs             | "See every big lot that just sold in your service area."              |

**Who uses it vs. who pays:** in solar and roofing, reps and canvassers use it daily and the owner
pays. Market the outcome (jobs won, fewer wasted knocks) to owners and the daily workflow (map,
route, opener) to reps. Reps move between companies, which makes them a referral channel (see
the rep loop below).

**Not yet:** franchises and national brands, and anyone who wants raw data (point them to the API
later). They pull the roadmap toward custom contracts.

## 3. Positioning

**Category:** signal-based lead generation for businesses that sell to households.

**One line:** Know which homes need you before they start looking.

**Against the alternatives:**

| They use today              | Why they switch to Frontrunner                                                      |
| --------------------------- | ----------------------------------------------------------------------------------- |
| Shared-lead marketplaces    | Our households aren't sold to five competitors, and we find them before they search |
| Hail-map tools              | Owners, scoring and outreach on top of the storm, plus signals beyond hail          |
| PropStream and skip tracers | Built for service sellers: trade plays, DNC-scrubbed lists, door-knock routes       |
| Raw data APIs               | No code: a map, a morning alert and an opener ready to send                         |

**Proof we lean on:** every lead shows the signals that fired and their public source. "Why this
house" is the product's best marketing line, so put it on every screenshot, page and email.

**ROI line:** one won job pays for a year. At a $10,000 roof, one extra job a year covers the Pro
plan nearly three times over.

## 4. The PLG funnel

Each stage has one job, one metric and the product hook that moves people to the next.

| Stage     | Definition                                      | Target         | What moves them                                                        |
| --------- | ----------------------------------------------- | -------------- | ---------------------------------------------------------------------- |
| Visit     | Lands on getfrontrunner.ai or an SEO page       | n/a            | Channel plan (section 6)                                               |
| Aha       | Runs a template play over their area, no signup | 25% of visits  | Trade picker plus ZIP box above the fold; result in under 60 seconds   |
| Signup    | Creates an account                              | 15% of plays   | Owner names blurred; "save this play and get tomorrow's matches"       |
| Activated | Sends first outreach within 7 days              | 40% of signups | 10 free unlocks, opener pre-written, postcard or route one click away  |
| Paid      | Pays within 60 days                             | 8% of signups  | Alerts 48 hours late on Free, 25-row cap, event-driven upgrade prompts |
| Expanded  | Adds areas, credits, seats or territory locks   | NRR over 100%  | Usage nudges at 80% of credits and zips; territory lock offers         |

### Aha moment

The Explorer at `/explorer` already runs a template play over any ZIP with owners blurred in the
API. Marketing's job is to get people there with as little friction as possible:

- The home page leads with "Pick your trade, type your ZIP" and nothing else above the fold.
- Every SEO page, ad and email deep-links into the Explorer with the trade and area already
  filled in (`/explorer?trade=roofing&zip=74012`), so the first screen is a result, not a form.
  The Explorer doesn't read these parameters yet; that is a small first build item.
- Show a count and a reason ("312 roofs over 10 years old took 1.5-inch hail in the last 7
  days"), then the map, then the blurred list. The number is the hook.

### Activation

Activation is "sent first outreach," because that is when a seller sees whether our households
answer. The first-run checklist after signup:

1. Save the play you just ran (up to 3 ZIPs on Free).
2. Unlock 10 households.
3. Send one thing: a postcard, a door-knock route, or a call list (DNC-scrubbed). The AI opener
   is already written and cites the signals.
4. Tag the outcome when you hear back (won, lost, no answer). This trains scoring and tells us
   who is getting value.

Day 1, 3 and 7 emails each push the next unchecked step, never a generic tour.

### Conversion triggers

Upgrade prompts fire on real events in the seller's area, not on a calendar:

- **Urgency (event signals):** "Hail just hit 74012. Pro sees these households now; your free
  alert arrives in 48 hours."
- **Volume (fit signals):** "Your play found 2,140 matches. Free shows 25."
- **Limits:** credits used up, a fourth ZIP, a second seat, a custom play.
- **Season:** annual plans with two months free, offered in each trade's off-season (roofing and
  outdoor in late fall and winter, solar ahead of rate changes and incentive deadlines).

### Pricing alignment

The business plan's tiers (Free, Starter $99, Pro $299, Scale from $799) and the placeholder plans
in the billing code (Free, Pro $99, Team $79 per seat) don't match yet. Pick one before launch.
This plan recommends the business plan's area-and-credit model, because ZIPs and unlocks map to
how much demand a seller gets, while seats don't matter to a two-person lawn crew. Whatever is
chosen, the pricing page and in-product prompts should use the same plan names.

## 5. Growth loops

Ranked by how soon each can ship and how much it compounds.

### Loop 1: programmatic SEO (city × signal)

Public pages on getfrontrunner.ai built from the property graph, for example "Hail in Tulsa, May
8", "Best Phoenix neighborhoods for solar", "Homes with big yards that sold in Austin this week".
Each page shows real, current numbers and ends in a live Explorer play for that area.

- **Start with:** the seeded metros (Tulsa, Phoenix), then every metro in the two launch states.
  Storm pages publish automatically within an hour of an NWS alert, when search interest spikes.
- **Quality bar:** search engines penalize thin, templated pages made at scale. Only publish a
  page when it has unique data (a real storm, real sales counts, a real solar distribution), a
  map and a chart, and noindex any page that would be empty. Pages update as data changes.
- **Measure:** indexed pages, organic visits, and visit-to-play rate per page type.

### Loop 2: homeowner reports

Outreach links to a branded report about the home ("Your storm exposure", "Your solar potential",
"Your yard"), under the seller's name with "powered by Frontrunner" in the footer. Homeowners share
them; sellers who receive one from a competitor ask where it came from.

- Keep reports factual and free of fear tactics, the same rule the opener prompt follows.
- The footer link goes to a seller-facing page, not a homeowner signup.

### Loop 3: play gallery

Sellers publish plays that work for them ("Storm response, old roofs, Oklahoma"); others fork
them. Each play page is public and indexable, like templates in Zapier or Notion, and credits its
author. Win rates shown only with the author's permission and only in aggregate.

### Loop 4: rep and crew referrals

Solar and roofing reps change companies often and bring tools with them. Give every user a
referral link worth 100 credits to both sides, and a bigger reward when the referred company pays
for Pro. Track referrals by trade to find which crews are spreading it.

### Loop 5: cross-trade handoffs

A roofer who wins a job can pass gutters, solar or tree work to another seller on the platform for
a referral fee, which invites a new account in a new trade. Build this after there is density in
one metro; it doesn't work with a thin network.

### Loop 6: source requests

Users vote on the next data source or county. When it ships, everyone who voted gets an email with
a play that uses it. This pulls dormant accounts back and tells us what to build.

## 6. Acquisition channels

Founder-led and low-cost first. Paid spend scales only on channels whose accounts activate.

| Channel                       | How we use it                                                                                                                                       | Phase  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Founder outreach              | Direct calls, DMs and visits to 10 sellers per vertical for interviews and the concierge pilot                                                      | Pre    |
| Trade communities             | Facebook groups for roofing, solar sales and lawn care; r/Roofing and r/lawncare; share storm and solar data posts with an Explorer link, not ads   | Pre, 1 |
| Storm-day playbook            | Within hours of a major hail event, publish the city page, post a map to local trade groups, email every seller in range                            | 1      |
| Content and video             | Short clips of a real play run on a real city ("the 300 roofs to knock in Plano this week"); a weekly storm recap                                   | 1      |
| Trade creators and podcasts   | Sponsor or co-create with door-to-door sales trainers and roofing, solar and lawn-care YouTubers; give them a custom code and a demo account        | 1, 2   |
| Search ads                    | Narrow terms only: "hail map leads", "solar leads [city]", "roofing leads after storm"; send to a prefilled Explorer                                | 2      |
| Paid social                   | Meta and YouTube retargeting of Explorer visitors, plus lookalikes of activated accounts                                                            | 2      |
| Integrations and marketplaces | Listings in the CRM and canvassing tools sellers already use (roofing CRMs, door-knock apps, Zapier); push leads both ways                          | 2, 3   |
| Suppliers and associations    | Co-marketing with roofing and solar distributors and local trade associations; member discounts                                                     | 3      |
| Trade shows                   | Walk, don't exhibit, in year one: International Roofing Expo (February), Equip Expo (October), RE+ (September). Book meetings with users in advance | 2, 3   |

**Outbound to sellers:** we email and call businesses, not homeowners, but the same discipline
applies: CAN-SPAM compliant email with a real unsubscribe, no autodialed or texted marketing without
consent, and our own suppression list. Practice what the product enforces.

## 7. Launch plan

Each phase starts only when the gate before it is met. Missing a gate means fixing data, scoring
or onboarding, not adding more channels.

### Phase 0: validate (now, about 6 weeks)

- Interview 10 sellers in each launch vertical in the two launch states.
- Run the concierge version: pull lists by hand from the property graph for 5 paying customers per
  vertical; track jobs won per 100 households contacted.
- Claim social handles; run the trademark search for "Frontrunner AI"; set up analytics (section 9).
- Build a waitlist from interviews and community posts; aim for 500 sellers.
- **Gate:** at least one vertical where concierge customers renew and can name a job we found.
  Lead the launch with that vertical.

### Phase 1: public Explorer and SEO (weeks 1–6 after the gate)

- Open the Explorer and template plays to everyone; publish city × signal pages for the launch
  states.
- Run the storm-day playbook on every significant hail event.
- Post one real play result a week in trade communities; ship the weekly storm recap email.
- Open free signup; invite the waitlist in batches of 100 so onboarding issues surface early.
- **Gate:** 25% visit-to-play and 15% play-to-signup on Explorer traffic.

### Phase 2: paid launch (weeks 6–12)

- Turn on unlocks, credits, real-time alerts and billing; launch annual plans.
- Publish the first case study per launch pack (with numbers the customer approves).
- Start small search and retargeting budgets; launch the referral program; sponsor two creators
  in the lead vertical.
- Ship homeowner reports and the play gallery.
- **Gate:** 40% activation and 8% free-to-paid on the first cohorts; payback under 3 months on paid
  channels.

### Phase 3: open the platform (months 4–12)

- Add the second-wave trades (HVAC, windows and insulation, movers, pest and security, insurance)
  with their own template plays and SEO pages.
- Integrations and marketplace listings; supplier and association partnerships.
- Product-led sales: when an account adds a fifth seat, passes 20 ZIPs or uses the API, a person
  offers territory locks and custom sources. Hire the first rep only when these signals outrun the
  founders.

## 8. Lifecycle and retention

The product's daily value is the morning alert. Retention marketing is mostly making that alert
better.

- **Daily alert email and push:** new households matching saved plays, with the signal that fired
  and one-click actions. Free accounts get it 48 hours late, with the delay stated.
- **Weekly digest:** jobs tagged won, households contacted, what's new in their area, one play from
  the gallery for their trade.
- **Win-back:** dormant 21 days and an event hits their area: "Hail hit your ZIP yesterday."
- **Seasonality:** for off-season trades, push fit plays (aging roofs, solar-ready homes) and
  annual plans so they don't churn in winter.
- **Expansion nudges:** at 80% of credits or ZIPs; when a teammate is invited on the free seat limit.

## 9. Measurement

Instrument these product events from day one, tied to workspace, trade and play, so every funnel
metric and the north-star number can be computed without guesswork:

`explorer_play_run`, `signup`, `play_saved`, `household_unlocked`, `outreach_sent` (by channel),
`outcome_tagged` (won, lost, no answer), `alert_opened`, `upgrade_prompt_shown`,
`checkout_started`, `subscription_started`, `referral_sent`, `seo_page_view`.

Weekly review, in this order:

1. Deals won per 100 households contacted, by trade and play.
2. Funnel rates from section 4, by channel and trade.
3. Paid channel CAC and payback.
4. Retention by monthly cohort, and net revenue retention.

UTM-tag every link and pass the trade and area through to the Explorer, so a page view, a play run
and a paid account can be tied back to the same source.

## 10. Budget (first six months)

Mostly founder time; cash goes where a channel has already shown activation.

| Item                       | Monthly         | Notes                                                   |
| -------------------------- | --------------- | ------------------------------------------------------- |
| Concierge data costs       | $500            | Skip tracing and postcards for pilot customers          |
| Search ads                 | $1,500–3,000    | From Phase 2; cut any term whose signups don't activate |
| Retargeting and lookalikes | $1,000          | From Phase 2                                            |
| Creator sponsorships       | $1,000–2,000    | Two creators in the lead vertical                       |
| Referral credits           | Usage-based     | Costs about $3 in data per 100 credits granted          |
| Trade show travel          | $2,000 per show | Walk the floor, pre-booked meetings                     |

## 11. Guardrails for marketing

Marketing copy follows the same rules as the product (see [compliance.md](compliance.md)):

- No fear tactics in ads, pages, reports or openers; cite facts and sources.
- Attribute government data and never imply endorsement by NWS, NOAA, NREL or any agency.
- Never market targeting by protected traits, or eligibility use of the data for credit or
  insurance.
- Promote direct mail and door-knocking as the default channels; don't promise bulk texting or
  autodialing.
- Respect storm-solicitation rules: some states restrict contractor solicitation after a
  declared disaster, so storm-day content should point sellers to the state rules in the product.
- Have counsel review homeowner reports, the opt-out page and marketing claims before launch.
  This plan is not legal advice.

## 12. Open questions

- Which launch vertical converts best in the concierge pilot? It decides the first SEO pages,
  creators and case studies.
- Final pricing: the business plan's area-and-credit tiers or the seat-based placeholders in billing.
- Does a territory lock become a paid add-on at launch or wait until a metro has enough sellers to
  make exclusivity valuable?
- Mireye and similar data APIs could launch a contractor app. Speed to a loved workflow and a
  public case-study library are the marketing answer; revisit positioning if that happens.
