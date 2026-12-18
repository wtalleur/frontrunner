# Notes for Claude

- pnpm + Turborepo monorepo. Build shared packages first (`pnpm build`) before typechecking apps.
- Node packages are CommonJS; `apps/web` is ESM and pre-bundles `@frontrunner/shared` in Vite.
- Schema changes: edit `packages/db/src/schema.ts`, then `pnpm db:generate`; never hand-edit generated migrations except the PostGIS bootstrap.
- Plays may only filter on `PARCEL_FIELDS` (compliance). Add a field there and in `apps/api/src/plays/play-query.ts` together.
- Temporal workflow code (`apps/worker/src/workflows`) must stay deterministic: import only types and `@temporalio/workflow`.
- Use `claude-opus-5-5` for Anthropic calls unless told otherwise.
