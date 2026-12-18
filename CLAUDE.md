# Notes for Claude

- pnpm + Turborepo monorepo. Build shared packages first (`pnpm build`) before typechecking apps.
- Node packages are CommonJS; `apps/web` is ESM and pre-bundles `@frontrunner/shared` in Vite.
- ORM is Prisma 7 (`packages/db/prisma/schema.prisma`, client generated into `packages/db/src/generated`, gitignored). Schema changes: edit the schema, then `pnpm db:migration:new` to create a migration and review its SQL.
- PostGIS columns (`parcels.location`, `signal_events.footprint`) are `Unsupported` in Prisma: read and write them with `$queryRaw`/`$executeRaw` and `Prisma.sql`, never string concatenation.
- Plays may only filter on `PARCEL_FIELDS` (compliance). Add a field there and in `apps/api/src/plays/play-query.ts` together.
- Temporal workflow code (`apps/worker/src/workflows`) must stay deterministic: import only types and `@temporalio/workflow`.
- Use `claude-opus-5-5` for Anthropic calls unless told otherwise.
