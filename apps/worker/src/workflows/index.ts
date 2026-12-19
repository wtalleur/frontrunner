import { ApplicationFailure, proxyActivities, workflowInfo } from "@temporalio/workflow";
// Type-only imports keep the workflow bundle free of non-deterministic code.
import type { SyncSourceInput, SyncSourceResult } from "@frontrunner/shared";
import type { Activities } from "../activities";

const bookkeeping = proxyActivities<Activities>({
  startToCloseTimeout: "30 seconds",
  retry: { maximumAttempts: 5 },
});

const ingest = proxyActivities<Activities>({
  startToCloseTimeout: "10 minutes",
  heartbeatTimeout: "2 minutes",
  retry: { initialInterval: "10 seconds", backoffCoefficient: 2, maximumAttempts: 4 },
});

/** Fetch one source, upsert its events, and record the run for monitoring. */
export async function syncSourceWorkflow({
  sourceKey,
}: SyncSourceInput): Promise<SyncSourceResult> {
  const runId = await bookkeeping.startSyncRun(sourceKey, workflowInfo().workflowId);
  try {
    const { fetched, upserted } = await ingest.fetchAndStore(sourceKey);
    await bookkeeping.finishSyncRun(runId, sourceKey, { ok: true, fetched, upserted });
    return { sourceKey, fetched, upserted };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.cause instanceof Error
          ? err.cause.message
          : err.message
        : String(err);
    await bookkeeping.finishSyncRun(runId, sourceKey, { ok: false, error: message });
    throw ApplicationFailure.fromError(err);
  }
}
