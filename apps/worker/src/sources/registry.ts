import type { SourceKey } from "@frontrunner/shared";
import type { WorkerEnv } from "../env";
import { nwsAlertsAdapter } from "./nws-alerts";
import type { SourceAdapter } from "./types";
import { usgsEarthquakesAdapter } from "./usgs-earthquakes";

/** Adding a source = write an adapter, register it here, flip `implemented` in the shared catalog. */
export function buildRegistry(env: WorkerEnv): Partial<Record<SourceKey, SourceAdapter>> {
  return {
    nws_alerts: nwsAlertsAdapter(env.NWS_USER_AGENT),
    usgs_earthquakes: usgsEarthquakesAdapter(),
  };
}
