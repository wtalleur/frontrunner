# Frontrunner AI

Signal-based lead generation for businesses that sell to households (B2B2C). Frontrunner joins
public signals (storms, permits, sales, solar potential, lot sizes and more) to every property,
then tells a roofer, solar installer or landscaper which homes need them now, who owns them and
how to reach them. Product site: [getfrontrunner.ai](https://getfrontrunner.ai).

## What is in this repository

| Path                | What it is                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`          | NestJS HTTP API: Signal Explorer plays, signal catalog and map layers, AI outreach openers (Anthropic), geocoding (Google Maps), health probes |
| `apps/worker`       | Temporal worker: durable, scheduled ingestion of data sources into the property graph                                                          |
| `apps/web`          | React + Vite app: marketing page, Signal Explorer map, open bids, data source status                                                           |
| `packages/shared`   | Domain model used everywhere: trades, signal catalog, play definitions and templates, scoring, outreach compliance rules                       |
| `packages/db`       | Postgres + PostGIS schema (Prisma ORM), migrations and a local seed                                                                            |
| `infra/docker`      | Local Postgres/PostGIS, Redis and Temporal via Docker Compose, plus the web nginx config                                                       |
| `infra/k8s`         | Kustomize manifests for GKE: base plus `staging` and `production` overlays                                                                     |
| `infra/terraform`   | Google Cloud foundation: VPC, GKE Autopilot, Cloud SQL, Memorystore, Artifact Registry, Secret Manager, Workload Identity for GitHub Actions   |
| `.github/workflows` | CI (lint, typecheck, test, image builds, infra validation) and deploy to GKE                                                                   |

Read [docs/architecture.md](docs/architecture.md) for how the pieces fit together,
[docs/deployment.md](docs/deployment.md) to stand up Google Cloud and DNS, and
[docs/compliance.md](docs/compliance.md) for the guardrails built into the product,
[docs/business-plan.md](docs/business-plan.md) for the plan and what is built so far, and
[docs/accounts-and-billing.md](docs/accounts-and-billing.md) for sign-in, workspaces and plans.

## Run it locally

Requirements: Node 22.12+, pnpm 10 (`corepack enable`), Docker.

```bash
cp .env.example .env          # fill in ANTHROPIC_API_KEY / GOOGLE_MAPS_API_KEY if you have them
pnpm install
pnpm infra:up                 # Postgres+PostGIS, Redis, Temporal (UI at http://localhost:8233)
pnpm build                    # builds shared packages the apps depend on
pnpm db:migrate && pnpm db:seed
pnpm dev                      # API :3000, web :5173, worker polling Temporal
```

Open http://localhost:5173/explorer, pick a play and run it over the seeded ZIP codes
(Tulsa `74012, 74133, 74137` or Phoenix `85044, 85048, 85254`). The worker registers Temporal
schedules that pull NWS alerts every 5 minutes, USGS earthquakes every 10, SPC storm reports
every 15, NIFC wildfire perimeters hourly, E-Rate bid requests every 6 hours, and Austin and
Chicago permits and Chicago business licenses daily. Open bids are
at http://localhost:5173/bids once that sync has run. To run a sync now:

```bash
curl -X POST localhost:3000/api/v1/admin/sources/nws_alerts/sync -H "authorization: Bearer $ADMIN_TOKEN"
```

Without API keys the app still runs: the map shows a placeholder and `/api/v1/outreach/opener`
returns 503. Sign-in (WorkOS) and billing (Stripe) stay off until their keys are set; see
[docs/accounts-and-billing.md](docs/accounts-and-billing.md).

## Everyday commands

```bash
pnpm lint            # ESLint across the monorepo
pnpm typecheck       # TypeScript in every package
pnpm test            # Vitest; database tests run when DATABASE_URL is set
pnpm format          # Prettier
pnpm db:migration:new  # new migration after editing packages/db/prisma/schema.prisma
```

## API at a glance

| Method and path                              | Purpose                                                      |
| -------------------------------------------- | ------------------------------------------------------------ |
| `GET /healthz`, `GET /readyz`                | Liveness and readiness (Postgres + Redis)                    |
| `GET /api/v1/plays/templates`                | Template plays per launch pack                               |
| `POST /api/v1/plays/templates/:slug/preview` | Run a template over `{ area }`; owners blurred, rows by plan |
| `POST /api/v1/plays/preview`                 | Run a custom play definition                                 |
| `GET /api/v1/signals/catalog`                | Event signals, fit fields and sources                        |
| `GET /api/v1/signals/sources`                | Live sync status per source                                  |
| `GET /api/v1/signals/events?bbox=w,s,e,n`    | Event footprints as GeoJSON for the map                      |
| `GET /api/v1/bids?state=&serviceType=&q=`    | Open bid requests (E-Rate Form 470); contacts when signed in |
| `POST /api/v1/outreach/opener`               | AI-written opener that cites the signals that fired          |
| `GET /api/v1/geo/geocode?q=`                 | Address or ZIP lookup (Google Geocoding, cached 30 days)     |
| `POST /api/v1/admin/sources/:key/sync`       | Start a source sync now (admin token)                        |
| `GET /api/v1/auth/login`, `/callback`        | Sign in with WorkOS AuthKit (email or Google)                |
| `GET /api/v1/auth/me`                        | Signed-in user, active workspace and role                    |
| `/api/v1/workspace/...`                      | Members, roles, invitations and claimed domains              |
| `/api/v1/billing/...`                        | Plans, Stripe Checkout, customer portal and webhook          |
