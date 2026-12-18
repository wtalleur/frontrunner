import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { Client, Connection, WorkflowIdReusePolicy } from "@temporalio/client";
import {
  WORKFLOW_TYPES,
  syncSourceWorkflowId,
  type SourceKey,
  type SyncSourceInput,
} from "@frontrunner/shared";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";

/** Lazily connects so the API boots (and serves reads) even when Temporal is down. */
@Injectable()
export class TemporalService {
  private readonly logger = new Logger(TemporalService.name);
  private connection: Promise<Connection> | null = null;

  constructor(@Inject(ENV) private readonly env: Env) {}

  private async client(): Promise<Client> {
    this.connection ??= Connection.connect({
      address: this.env.TEMPORAL_ADDRESS,
      ...(this.env.TEMPORAL_API_KEY ? { tls: true, apiKey: this.env.TEMPORAL_API_KEY } : {}),
    }).catch((err) => {
      this.connection = null;
      throw err;
    });
    try {
      return new Client({
        connection: await this.connection,
        namespace: this.env.TEMPORAL_NAMESPACE,
      });
    } catch (err) {
      this.logger.error(
        `Temporal unreachable at ${this.env.TEMPORAL_ADDRESS}: ${(err as Error).message}`,
      );
      throw new ServiceUnavailableException("Workflow engine unavailable");
    }
  }

  /** Starts a source sync now. A sync already running for the source is reused, not duplicated. */
  async startSourceSync(sourceKey: SourceKey) {
    const client = await this.client();
    const input: SyncSourceInput = { sourceKey };
    const handle = await client.workflow.start(WORKFLOW_TYPES.syncSource, {
      taskQueue: this.env.TEMPORAL_TASK_QUEUE,
      workflowId: `${syncSourceWorkflowId(sourceKey)}:manual`,
      workflowIdReusePolicy: WorkflowIdReusePolicy.ALLOW_DUPLICATE,
      workflowIdConflictPolicy: "USE_EXISTING",
      args: [input],
    });
    return { workflowId: handle.workflowId, runId: handle.firstExecutionRunId };
  }

  async close() {
    if (this.connection) await (await this.connection).close();
  }
}
