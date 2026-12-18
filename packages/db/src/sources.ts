import { SOURCES } from "@frontrunner/shared";
import type { Database } from "./client";
import { signalSources } from "./schema";

/** Make sure every source in the shared catalog has a row. Safe to run repeatedly. */
export async function ensureSignalSources(db: Database) {
  const rows = Object.values(SOURCES).map((s) => ({ key: s.key, name: s.name }));
  await db.insert(signalSources).values(rows).onConflictDoNothing({ target: signalSources.key });
}
