import type { SourceKey } from "@frontrunner/shared";
import type { WorkerEnv } from "../env";
import { nifcWildfirePerimetersAdapter } from "./nifc-wildfire-perimeters";
import { nwsAlertsAdapter } from "./nws-alerts";
import { BUSINESS_LICENSE_DATASETS, PERMIT_DATASETS, socrataAdapter } from "./socrata-city-records";
import { spcStormReportsAdapter } from "./spc-storm-reports";
import type { SourceAdapter } from "./types";
import { usacErateForm470Adapter } from "./usac-erate-form-470";
import { usgsEarthquakesAdapter } from "./usgs-earthquakes";

/** Adding a source = write an adapter, register it here, flip `implemented` in the shared catalog. */
export function buildRegistry(env: WorkerEnv): Partial<Record<SourceKey, SourceAdapter>> {
  return {
    nws_alerts: nwsAlertsAdapter(env.NWS_USER_AGENT),
    usgs_earthquakes: usgsEarthquakesAdapter(),
    spc_storm_reports: spcStormReportsAdapter(),
    nifc_wildfire_perimeters: nifcWildfirePerimetersAdapter(),
    socrata_permits: socrataAdapter("socrata_permits", PERMIT_DATASETS, env.SOCRATA_APP_TOKEN),
    socrata_business_licenses: socrataAdapter(
      "socrata_business_licenses",
      BUSINESS_LICENSE_DATASETS,
      env.SOCRATA_APP_TOKEN,
    ),
    usac_erate_form_470: usacErateForm470Adapter(env.SOCRATA_APP_TOKEN),
  };
}
