import type { SourceKey } from "./signals";

/** Names shared by the API (which starts workflows) and the worker (which runs them). */
export const TASK_QUEUE_DEFAULT = "frontrunner-main";

export const WORKFLOW_TYPES = {
  syncSource: "syncSourceWorkflow",
} as const;

export interface SyncSourceInput {
  sourceKey: SourceKey;
}

export interface SyncSourceResult {
  sourceKey: SourceKey;
  fetched: number;
  upserted: number;
}

export const syncSourceWorkflowId = (sourceKey: SourceKey) => `sync-source:${sourceKey}`;
export const syncSourceScheduleId = (sourceKey: SourceKey) => `schedule:sync-source:${sourceKey}`;
