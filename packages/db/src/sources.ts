import { SOURCES } from "@frontrunner/shared";
import type { Database } from "./client";

/** Make sure every source in the shared catalog has a row. Safe to run repeatedly. */
export async function ensureSignalSources(prisma: Database) {
  await prisma.signalSource.createMany({
    data: Object.values(SOURCES).map((s) => ({ key: s.key, name: s.name })),
    skipDuplicates: true,
  });
}
