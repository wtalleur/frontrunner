import { Client, Connection } from "@temporalio/client";
import { NativeConnection, Worker } from "@temporalio/worker";
import { createDb, ensureSignalSources } from "@frontrunner/db";
import { createActivities } from "./activities";
import { loadEnv } from "./env";
import { ensureSchedules } from "./schedules";
import { buildRegistry } from "./sources/registry";

async function main() {
  const env = loadEnv();
  const { prisma, close } = createDb(env.DATABASE_URL);
  await ensureSignalSources(prisma);

  const tlsOptions = env.TEMPORAL_API_KEY ? { tls: true, apiKey: env.TEMPORAL_API_KEY } : {};
  const connection = await NativeConnection.connect({
    address: env.TEMPORAL_ADDRESS,
    ...tlsOptions,
  });

  if (env.ENSURE_SCHEDULES) {
    const clientConnection = await Connection.connect({
      address: env.TEMPORAL_ADDRESS,
      ...tlsOptions,
    });
    const client = new Client({ connection: clientConnection, namespace: env.TEMPORAL_NAMESPACE });
    await ensureSchedules(client, env.TEMPORAL_TASK_QUEUE, (m) => console.log(m));
    await clientConnection.close();
  }

  const worker = await Worker.create({
    connection,
    namespace: env.TEMPORAL_NAMESPACE,
    taskQueue: env.TEMPORAL_TASK_QUEUE,
    workflowsPath: require.resolve("./workflows"),
    activities: createActivities(prisma, buildRegistry(env)),
  });

  console.log(`Worker polling ${env.TEMPORAL_TASK_QUEUE} on ${env.TEMPORAL_ADDRESS}`);
  try {
    await worker.run(); // resolves after SIGINT/SIGTERM once in-flight tasks drain
  } finally {
    await connection.close();
    await close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
