import { Client, ScheduleAlreadyRunning, ScheduleOverlapPolicy } from "@temporalio/client";
import {
  SOURCES,
  WORKFLOW_TYPES,
  syncSourceScheduleId,
  syncSourceWorkflowId,
  type SyncSourceInput,
} from "@frontrunner/shared";

/** Creates a Temporal schedule for every implemented source that has a cron. Idempotent. */
export async function ensureSchedules(
  client: Client,
  taskQueue: string,
  log: (msg: string) => void,
) {
  for (const source of Object.values(SOURCES)) {
    if (!source.implemented || !source.schedule) continue;
    const args: [SyncSourceInput] = [{ sourceKey: source.key }];
    try {
      await client.schedule.create({
        scheduleId: syncSourceScheduleId(source.key),
        spec: { cronExpressions: [source.schedule] },
        policies: { overlap: ScheduleOverlapPolicy.SKIP, catchupWindow: "10 minutes" },
        action: {
          type: "startWorkflow",
          workflowType: WORKFLOW_TYPES.syncSource,
          workflowId: syncSourceWorkflowId(source.key),
          taskQueue,
          args,
        },
      });
      log(`created schedule for ${source.key} (${source.schedule})`);
    } catch (err) {
      if (!(err instanceof ScheduleAlreadyRunning)) throw err;
    }
  }
}
